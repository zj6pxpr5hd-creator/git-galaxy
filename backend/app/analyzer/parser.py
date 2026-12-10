from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

import tree_sitter_javascript as ts_js
import tree_sitter_python as ts_py
import tree_sitter_typescript as ts_ts
from tree_sitter import Language, Node, Parser

from app.models import NodeLanguage

_JS_LANG = Language(ts_js.language())
_TS_LANG = Language(ts_ts.language_typescript())
_TSX_LANG = Language(ts_ts.language_tsx())
_PY_LANG = Language(ts_py.language())

_BRANCH_NODE_TYPES = {
    "if_statement",
    "else_clause",
    "elif_clause",
    "for_statement",
    "for_in_statement",
    "while_statement",
    "do_statement",
    "catch_clause",
    "except_clause",
    "switch_case",
    "case_clause",
    "ternary_expression",
    "conditional_expression",
}


@dataclass(frozen=True)
class RawImport:
    specifier: str
    kind: Literal["import", "dynamic-import"] = "import"
    # For Python relative imports: number of leading dots (0 = absolute)
    relative_level: int = 0


@dataclass
class ParsedModule:
    imports: list[RawImport] = field(default_factory=list)
    exports: list[str] = field(default_factory=list)
    complexity: float = 1.0


def _get_parser(rel_path: str, language: NodeLanguage) -> Parser | None:
    ext = Path(rel_path).suffix.lower()
    if language == "python":
        return Parser(_PY_LANG)
    if language == "typescript":
        return Parser(_TSX_LANG if ext == ".tsx" else _TS_LANG)
    if language == "javascript":
        return Parser(_JS_LANG)
    return None


def _strip_quotes(text: str) -> str:
    if len(text) >= 2 and text[0] in ("'", '"', "`") and text[-1] == text[0]:
        return text[1:-1]
    return text


def _node_text(node: Node, source: bytes) -> str:
    return source[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def _walk(node: Node):
    yield node
    for child in node.children:
        yield from _walk(child)


def _extract_js_ts(root: Node, source: bytes) -> tuple[list[RawImport], list[str]]:
    imports: list[RawImport] = []
    exports: list[str] = []

    for node in _walk(root):
        ntype = node.type

        if ntype in ("import_statement", "export_statement"):
            source_node = node.child_by_field_name("source")
            if source_node is not None:
                spec = _strip_quotes(_node_text(source_node, source))
                if spec:
                    imports.append(RawImport(specifier=spec, kind="import"))

            if ntype == "export_statement":
                decl = node.child_by_field_name("declaration")
                if decl is not None:
                    name_node = decl.child_by_field_name("name")
                    if name_node is not None:
                        exports.append(_node_text(name_node, source))

        elif ntype == "call_expression":
            fn = node.child_by_field_name("function")
            args = node.child_by_field_name("arguments")
            if fn is not None and args is not None:
                fn_text = _node_text(fn, source).strip()
                if fn_text in ("require", "import"):
                    for arg in args.named_children:
                        if arg.type == "string":
                            spec = _strip_quotes(_node_text(arg, source))
                            if spec:
                                kind: Literal["import", "dynamic-import"] = (
                                    "dynamic-import" if fn_text == "import" else "import"
                                )
                                imports.append(RawImport(specifier=spec, kind=kind))
                            break

    return imports, exports


def _extract_python(root: Node, source: bytes) -> tuple[list[RawImport], list[str]]:
    imports: list[RawImport] = []
    exports: list[str] = []

    for node in _walk(root):
        ntype = node.type

        if ntype == "import_statement":
            for child in node.named_children:
                if child.type == "dotted_name":
                    imports.append(RawImport(specifier=_node_text(child, source)))
                elif child.type == "aliased_import":
                    name = child.child_by_field_name("name")
                    if name is not None:
                        imports.append(RawImport(specifier=_node_text(name, source)))

        elif ntype == "import_from_statement":
            mod_node = node.child_by_field_name("module_name")
            if mod_node is not None:
                if mod_node.type == "relative_import":
                    raw = _node_text(mod_node, source)
                    dots = len(raw) - len(raw.lstrip("."))
                    rest = raw[dots:]
                    imports.append(
                        RawImport(specifier=rest, kind="import", relative_level=dots)
                    )
                else:
                    imports.append(RawImport(specifier=_node_text(mod_node, source)))

    for child in root.named_children:
        if child.type in ("function_definition", "class_definition"):
            name_node = child.child_by_field_name("name")
            if name_node is not None:
                name = _node_text(name_node, source)
                if not name.startswith("_"):
                    exports.append(name)

    return imports, exports


def parse_module(rel_path: str, language: NodeLanguage, source: bytes) -> ParsedModule:
    """Parse a source file with Tree-sitter to extract imports, exports, and complexity."""
    parser = _get_parser(rel_path, language)
    if parser is None:
        return ParsedModule()

    tree = parser.parse(source)
    root = tree.root_node

    if language == "python":
        imports, exports = _extract_python(root, source)
    else:
        imports, exports = _extract_js_ts(root, source)

    branch_count = 0
    for node in _walk(root):
        if node.type in _BRANCH_NODE_TYPES:
            branch_count += 1
        elif node.type in ("binary_expression", "boolean_operator"):
            op_node = node.child_by_field_name("operator")
            if op_node is not None and _node_text(op_node, source) in ("&&", "||", "and", "or"):
                branch_count += 1

    # Deduplicate exports preserving order
    seen: set[str] = set()
    unique_exports: list[str] = []
    for exp in exports:
        if exp not in seen:
            seen.add(exp)
            unique_exports.append(exp)

    complexity = round(1.0 + branch_count * 0.8, 1)
    return ParsedModule(imports=imports, exports=unique_exports, complexity=complexity)
