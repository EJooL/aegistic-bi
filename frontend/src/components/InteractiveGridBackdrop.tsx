import React, { useEffect, useRef } from 'react';

/**
 * Stationary white-gray architectural grid with radial vignette that
 * smoothly lifts (3D Gaussian dome elevation) directly under the cursor.
 */
export const InteractiveGridBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const CELL = 44;
    const SIGMA = 115; // Gaussian dome spread
    const TWO_SIGMA_SQ = 2 * SIGMA * SIGMA;
    const LIFT_Y = 14; // Vertical lift under cursor
    const EXPAND_XY = 0.08; // Subtle 3D perspective bulge

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;

    const target = { x: -9999, y: -9999, active: false };
    const pointer = { x: -9999, y: -9999, strength: 0 };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      target.x = e.clientX;
      target.y = e.clientY;
      target.active = true;
    };

    const onPointerLeave = () => {
      target.active = false;
    };

    const liftVertex = (gx: number, gy: number): [number, number, number] => {
      if (prefersReduced || pointer.strength < 0.003) {
        return [gx, gy, 0];
      }

      const dx = gx - pointer.x;
      const dy = gy - pointer.y;
      const distSq = dx * dx + dy * dy;

      if (distSq > SIGMA * SIGMA * 9) {
        return [gx, gy, 0];
      }

      // Smooth Gaussian dome (0 at edges, 1 at cursor center)
      const dome = Math.exp(-distSq / TWO_SIGMA_SQ) * pointer.strength;

      // Lift upward (-Y) + slight perspective expansion around center
      const lx = gx + dx * EXPAND_XY * dome;
      const ly = gy - LIFT_Y * dome + dy * EXPAND_XY * dome;

      return [lx, ly, dome];
    };

    const render = () => {
      if (target.active) {
        if (pointer.x < -5000) {
          pointer.x = target.x;
          pointer.y = target.y;
        } else {
          pointer.x += (target.x - pointer.x) * 0.14;
          pointer.y += (target.y - pointer.y) * 0.14;
        }
        pointer.strength += (1 - pointer.strength) * 0.12;
      } else {
        pointer.strength *= 0.9;
        if (pointer.strength < 0.002) pointer.strength = 0;
      }

      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / CELL) + 2;
      const rows = Math.ceil(height / CELL) + 2;

      const pts: [number, number, number][][] = new Array(rows);
      for (let r = 0; r < rows; r++) {
        const rowArr: [number, number, number][] = new Array(cols);
        const gy = (r - 1) * CELL;
        for (let c = 0; c < cols; c++) {
          const gx = (c - 1) * CELL;
          rowArr[c] = liftVertex(gx, gy);
        }
        pts[r] = rowArr;
      }

      ctx.lineWidth = 1;

      // Horizontal lines
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const [x1, y1, g1] = pts[r][c];
          const [x2, y2, g2] = pts[r][c + 1];
          const lift = Math.max(g1, g2);
          const alpha = 0.055 + lift * 0.22;
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      // Vertical lines
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows - 1; r++) {
          const [x1, y1, g1] = pts[r][c];
          const [x2, y2, g2] = pts[r + 1][c];
          const lift = Math.max(g1, g2);
          const alpha = 0.055 + lift * 0.22;
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Crisp Dark Vignette Overlay */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 70% at 50% 45%, transparent 25%, rgba(8, 9, 10, 0.72) 76%, #08090A 100%)',
        }}
      />
    </div>
  );
};
