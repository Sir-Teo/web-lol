import type { Page } from '@playwright/test';

type Point = { x: number; y: number };
type CameraDraw = {
  corners: Point[];
  frame: number;
  timeMs: number;
  wheels: { deltaY: number; frame: number; prevented: boolean }[];
};
type CameraWindow = typeof window & { cameraDraw: CameraDraw };

export async function observeMinimapViewport(page: Page) {
  await page.addInitScript(() => {
    // Read the camera footprint drawn on the public minimap, including in production.
    const draw: CameraDraw = { corners: [], frame: 0, timeMs: 0, wheels: [] };
    (window as CameraWindow).cameraDraw = draw;
    const canvas2d = CanvasRenderingContext2D.prototype;
    const moveTo = canvas2d.moveTo;
    const lineTo = canvas2d.lineTo;
    let path: Point[] = [];
    canvas2d.moveTo = function (x, y) {
      if (this.canvas.id === 'minimap') path = [{ x, y }];
      moveTo.call(this, x, y);
    };
    canvas2d.lineTo = function (x, y) {
      if (this.canvas.id === 'minimap' && path.push({ x, y }) === 4) {
        draw.corners = path;
        draw.frame++;
        draw.timeMs = performance.now();
      }
      lineTo.call(this, x, y);
    };
    window.addEventListener('wheel', (event) => {
      if (event.isTrusted && (event.target as Element).id === 'battlefield') {
        draw.wheels.push({
          deltaY: event.deltaY,
          frame: draw.frame,
          prevented: event.defaultPrevented,
        });
      }
    });
  });
  return () => page.evaluate(() => (window as CameraWindow).cameraDraw);
}
