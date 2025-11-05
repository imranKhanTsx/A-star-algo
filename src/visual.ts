import { Graphics } from "pixi.js";
import { Point } from "./pathFinding";

export function drawCandidateGrid(debugLayer: Graphics, candidates: Point[], color = 0xffffff) {
  debugLayer.clear();

  // Draw small circles for each grid point
  for (const p of candidates) {
    debugLayer.beginFill(color, 0.5);
    debugLayer.drawCircle(p.x, p.y, 3);
    debugLayer.endFill();
  }

  // Optional: draw faint lines between nearby points
  const threshold = 100; // max distance to connect
  debugLayer.lineStyle(1, 0xffcc00, 0.15);

  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i];
      const b = candidates[j];
      if (a.x === b.x || a.y === b.y) { // axis-aligned
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.abs(dx) + Math.abs(dy);
        if (dist < threshold) {
          debugLayer.moveTo(a.x, a.y);
          debugLayer.lineTo(b.x, b.y);
        }
      }
    }
  }
}
