import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const backendDir = resolve(repoRoot, "backend");
const virtualenvPython = resolve(
  backendDir,
  process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python"
);
const fallbackPython = process.platform === "win32" ? "python" : "python3";
const python = process.env.PYTHON ?? (existsSync(virtualenvPython) ? virtualenvPython : fallbackPython);

const result = spawnSync(python, ["-m", "app.cli", "refresh-demos"], {
  cwd: backendDir,
  stdio: "inherit",
});

if (result.error) {
  console.error(`Could not run demo layout refresh with '${python}': ${result.error.message}`);
  process.exit(1);
}
if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
