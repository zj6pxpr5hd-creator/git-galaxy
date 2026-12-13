import { useEffect, type RefObject } from "react";
import { renderGalaxyBackdrop } from "./backdropRenderer";

interface UseGalaxyBackdropOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
}

export function useGalaxyBackdrop({ canvasRef }: UseGalaxyBackdropOptions) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let rafId = 0;
    const render = () => {
      rafId = 0;
      renderGalaxyBackdrop(canvas);
    };
    const scheduleRender = () => {
      if (rafId === 0) rafId = requestAnimationFrame(render);
    };
    const resizeObserver = new ResizeObserver(scheduleRender);
    resizeObserver.observe(canvas);

    window.addEventListener("resize", scheduleRender);
    scheduleRender();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener("resize", scheduleRender);
    };
  }, [canvasRef]);
}
