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
  const iconPx = size === 'sm' ? 24 : 26;
  const wordmarkClass = size === 'sm' ? 'text-[15.5px]' : 'text-[16.5px]';

  const content = (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* Backgroundless Full-Scale Aegistic BI Emblem */}
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M14.5 2.5L4.0 29.0H9.2L14.5 14.2L19.8 29.0H25.0L14.5 2.5Z"
          fill="#F7F8F8"
        />
        <path
          d="M2.5 25.5L11.8 19.2L16.8 22.4L28.5 7.2"
          stroke="#34D399"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21.8 7.0H29.0V14.2"
          stroke="#34D399"
          strokeWidth="3.2"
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
