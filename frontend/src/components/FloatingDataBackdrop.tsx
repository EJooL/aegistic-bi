import React, { useEffect, useState } from 'react';

/**
 * Subtle, scroll-responsive geometric data motifs floating in the Hero margins.
 * Uses GPU-composited translate3d transforms and stays pointer-events-none
 * behind foreground content (z-0 vs z-10).
 */
export const FloatingDataBackdrop: React.FC = () => {
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        setScrollY(window.scrollY || 0);
      });
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Clamp parallax offset so elements stay graceful even far down the page
  const y = Math.min(scrollY, 900);

  return (
    <div
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
      aria-hidden="true"
    >
      {/* 1. Top-Left: Mini Ascending Bar Chart Motif */}
      <div
        className="hidden md:block absolute top-10 left-[3%] opacity-40 transition-transform duration-75 ease-out will-change-transform"
        style={{
          transform: `translate3d(0, ${(y * -0.1).toFixed(1)}px, 0) rotate(${(-3 + y * 0.012).toFixed(2)}deg)`,
        }}
      >
        <svg width="72" height="56" viewBox="0 0 72 56" fill="none">
          <rect x="4" y="30" width="12" height="22" stroke="#BDC4D0" strokeWidth="1.5" fill="#F7F8FA" />
          <rect x="22" y="20" width="12" height="32" stroke="#09090B" strokeWidth="1.5" fill="#5BC2F4" fillOpacity="0.45" />
          <rect x="40" y="10" width="12" height="42" stroke="#09090B" strokeWidth="1.5" fill="#FF0F5B" fillOpacity="0.25" />
          <line x1="0" y1="53" x2="62" y2="53" stroke="#BDC4D0" strokeWidth="1.5" />
        </svg>
      </div>

      {/* 2. Top-Center-Right: Subtle Governed Metric Tag */}
      <div
        className="hidden lg:block absolute top-12 left-[43%] opacity-55 transition-transform duration-75 ease-out will-change-transform"
        style={{
          transform: `translate3d(${(y * 0.04).toFixed(1)}px, ${(y * 0.09).toFixed(1)}px, 0)`,
        }}
      >
        <div className="px-2.5 py-1 bg-[#FFFFFF]/90 border border-[#BDC4D0] text-[11px] font-bold text-[#4B5563] inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 bg-[#5BC2F4]" />
          <span>gold.fact_orders</span>
        </div>
      </div>

      {/* 3. Top-Right: Sparkline Trend Curve */}
      <div
        className="hidden md:block absolute top-8 right-[3%] opacity-45 transition-transform duration-75 ease-out will-change-transform"
        style={{
          transform: `translate3d(0, ${(y * -0.12).toFixed(1)}px, 0) rotate(${(2 - y * 0.01).toFixed(2)}deg)`,
        }}
      >
        <svg width="96" height="52" viewBox="0 0 96 52" fill="none">
          <polyline
            points="6,42 26,32 46,36 68,16 90,10"
            stroke="#5BC2F4"
            strokeWidth="2"
            fill="none"
          />
          <rect x="3" y="39" width="6" height="6" fill="#FFFFFF" stroke="#09090B" strokeWidth="1.2" />
          <rect x="23" y="29" width="6" height="6" fill="#FFFFFF" stroke="#09090B" strokeWidth="1.2" />
          <rect x="43" y="33" width="6" height="6" fill="#FFFFFF" stroke="#09090B" strokeWidth="1.2" />
          <rect x="65" y="13" width="6" height="6" fill="#FFFFFF" stroke="#09090B" strokeWidth="1.2" />
          <rect x="87" y="7" width="6" height="6" fill="#FF0F5B" stroke="#09090B" strokeWidth="1.2" />
        </svg>
      </div>

      {/* 4. Bottom-Left: AST Guardrail Shield Outline */}
      <div
        className="hidden lg:block absolute bottom-12 left-[4%] opacity-35 transition-transform duration-75 ease-out will-change-transform"
        style={{
          transform: `translate3d(0, ${(y * 0.11).toFixed(1)}px, 0) rotate(${(-4 + y * 0.015).toFixed(2)}deg)`,
        }}
      >
        <svg width="56" height="62" viewBox="0 0 32 36" fill="none">
          <path
            d="M16 2L29 7V17C29 25.5 23.2 31.8 16 34C8.8 31.8 3 25.5 3 17V7L16 2Z"
            stroke="#BDC4D0"
            strokeWidth="1.6"
            fill="#F7F8FA"
          />
          <path d="M11 18L14.5 21.5L21.5 14" stroke="#FF0F5B" strokeWidth="2" />
        </svg>
      </div>

      {/* 5. Lower-Center Gap: Rotated Geometric Diamond + Read-Only Tag */}
      <div
        className="hidden xl:block absolute bottom-16 left-[42%] opacity-50 transition-transform duration-75 ease-out will-change-transform"
        style={{
          transform: `translate3d(${(y * -0.05).toFixed(1)}px, ${(y * -0.08).toFixed(1)}px, 0)`,
        }}
      >
        <div className="px-2.5 py-1 bg-[#FFFFFF]/90 border border-[#BDC4D0] text-[11px] font-bold text-[#4B5563] inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 bg-[#FF0F5B]" />
          <span>SELECT · READ_ONLY</span>
        </div>
      </div>

      {/* 6. Bottom-Right: Crisp 4x4 Data Matrix Grid */}
      <div
        className="hidden md:block absolute bottom-10 right-[3%] opacity-45 transition-transform duration-75 ease-out will-change-transform"
        style={{
          transform: `translate3d(0, ${(y * 0.14).toFixed(1)}px, 0)`,
        }}
      >
        <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
          {[0, 1, 2, 3].map((row) =>
            [0, 1, 2, 3].map((col) => {
              const isAccent = (row === 1 && col === 2) || (row === 2 && col === 1);
              return (
                <rect
                  key={`${row}-${col}`}
                  x={col * 16 + 2}
                  y={row * 16 + 2}
                  width="6"
                  height="6"
                  fill={isAccent ? '#67689E' : '#BDC4D0'}
                  fillOpacity={isAccent ? 0.65 : 0.7}
                />
              );
            })
          )}
        </svg>
      </div>
    </div>
  );
};
