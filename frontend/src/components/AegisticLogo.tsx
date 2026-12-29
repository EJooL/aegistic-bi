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
      {/* Aegistic BI Emblem: Aegistic "A" Apex + Profit-Green Ascending Trend Arrow */}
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
        {/* Architectural Aegistic A-apex */}
        <path
          d="M15.2 7.5L8.2 23.5H11.5L15.2 14.6L18.9 23.5H22.2L15.2 7.5Z"
          fill="#F7F8F8"
          fillOpacity="0.94"
        />
        {/* Profit-green ascending trend vector */}
        <path
          d="M7.5 21.5L13.5 17.6L16.7 19.6L23.4 10.2"
          stroke="#34D399"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Crisp upward arrow head */}
        <path
          d="M19.4 10.2H23.6V14.4"
          stroke="#34D399"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <span className="flex flex-col text-left leading-none">
        <span
          className={`font-display ${wordmarkClass} font-semibold tracking-[-0.03em] text-[#F7F8F8]`}
        >
          Aegistic BI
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
        aria-label="Aegistic BI Home"
      >
        {content}
      </button>
    );
  }

  return content;
};
