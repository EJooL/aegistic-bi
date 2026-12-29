import React from 'react';

/**
 * Pure static CSS white-gray architectural grid with radial vignette.
 * Zero JavaScript, zero canvas, zero pointer listeners.
 */
export const InteractiveGridBackdrop: React.FC = () => {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255, 255, 255, 0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.055) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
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
