import React from 'react';

interface AegisticLogoProps {
  onClick?: () => void;
  showSubtitle?: boolean;
  size?: 'sm' | 'md';
  variant?: 'light' | 'dark';
}

export const AegisticLogo: React.FC<AegisticLogoProps> = ({
  onClick,
  showSubtitle = false,
  size = 'md',
}) => {
  const iconPx = size === 'sm' ? 22 : 24;
  const wordmarkClass = size === 'sm' ? 'text-[15.5px]' : 'text-[16.5px]';

  const content = (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* Minimal Geometric "A" Apex Monogram */}
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="29"
          height="29"
          rx="7"
          fill="#111215"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1.25"
        />
        {/* Clean architectural A-apex */}
        <path
          d="M16 7.5L8.75 23.5H12.1L16 14.4L19.9 23.5H23.25L16 7.5Z"
          fill="#F7F8F8"
        />
        {/* Subtle Linear-indigo precision crossbar */}
        <rect x="13.2" y="19.2" width="5.6" height="2.2" rx="1.1" fill="#5E6AD2" />
      </svg>

      <span className="flex flex-col text-left leading-none">
        <span
          className={`font-display ${wordmarkClass} font-semibold tracking-[-0.03em] text-[#F7F8F8]`}
        >
          AegisticBI
        </span>
        {showSubtitle && (
          <span className="text-[11px] font-normal tracking-[-0.01em] text-[#8A8F98] mt-1">
            Verified Semantic BI
          </span>
        )}
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center focus:outline-none hover:opacity-85 transition-opacity"
        aria-label="AegisticBI Home"
      >
        {content}
      </button>
    );
  }

  return content;
};
