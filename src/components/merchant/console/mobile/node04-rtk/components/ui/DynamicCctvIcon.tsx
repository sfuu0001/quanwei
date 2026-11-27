import React from 'react';

interface DynamicCctvIconProps {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  showLiveDot?: boolean;
}

/**
 * DynamicCctvIcon
 * 
 * An animated, high-precision industrial surveillance camera icon:
 * - Dynamic CCTV camera body with smooth continuous pan oscillation (left-to-right scanning)
 * - Lens infrared laser / scanning beam with subtle breathing glow
 * - Live RED recording indicator LED with animated radar ping wave
 * - Forward signal telemetry broadcast wave arcs
 */
export const DynamicCctvIcon: React.FC<DynamicCctvIconProps> = ({
  size = 'sm',
  className = '',
  showLiveDot = true,
}) => {
  const dimensions =
    size === 'xs'
      ? { w: 14, h: 14, iconSize: 13, dotSize: 'w-1.5 h-1.5' }
      : size === 'md'
      ? { w: 20, h: 20, iconSize: 18, dotSize: 'w-2 h-2' }
      : { w: 16, h: 16, iconSize: 15, dotSize: 'w-1.5 h-1.5' };

  return (
    <span
      className={`inline-flex items-center justify-center relative shrink-0 select-none ${className}`}
      style={{ width: dimensions.w, height: dimensions.h }}
      aria-label="CCTV动态摄像头"
    >
      <svg
        width={dimensions.iconSize}
        height={dimensions.iconSize}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
      >
        {/* Mount Bracket Fixed Base */}
        <path
          d="M2 7V17M2 12H5.5"
          stroke="#64748b"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Pivot Joint */}
        <circle cx="5.5" cy="12" r="1.5" fill="#475569" />

        {/* Oscillating CCTV Camera Body (Animated Pan Scanning) */}
        <g className="animate-cctv-pan origin-[5.5px_12px]">
          {/* Support arm to camera body */}
          <path
            d="M5.5 12L8.5 11"
            stroke="#475569"
            strokeWidth="1.6"
            strokeLinecap="round"
          />

          {/* Camera Sunshield / Hood */}
          <path
            d="M7 8L16.5 6.5C17.2 6.4 17.8 6.9 17.9 7.6L18 8.2"
            stroke="#006699"
            strokeWidth="1.6"
            strokeLinecap="round"
          />

          {/* Main Camera Barrel Housing */}
          <path
            d="M8 8.5H16C16.8 8.5 17.5 9.2 17.5 10V12.5C17.5 13.3 16.8 14 16 14H8C7.4 14 7 13.6 7 13V9.5C7 8.9 7.4 8.5 8 8.5Z"
            fill="#0284c7"
            fillOpacity="0.12"
            stroke="#006699"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />

          {/* Front Optical Lens */}
          <rect
            x="17"
            y="9.2"
            width="1.8"
            height="4"
            rx="0.8"
            fill="#0284c7"
          />

          {/* Inner Lens Core Reflection */}
          <circle cx="18" cy="11.2" r="0.6" fill="#38bdf8" />

          {/* Forward Scanning Light Cone / Beam */}
          <path
            d="M19 10L23.5 7.5V14.8L19 12.3V10Z"
            fill="url(#cctvBeamGrad)"
            className="animate-cctv-beam"
          />

          {/* Live Recording Red LED on camera head */}
          <circle cx="15.2" cy="10" r="1" fill="#ef4444" className="animate-pulse" />
        </g>

        {/* Telemetry Radar Wave Arcs (Radiating Forward) */}
        <path
          d="M20.5 7.5C21.8 8.6 22.5 10.2 22.5 12C22.5 13.8 21.8 15.4 20.5 16.5"
          stroke="#006699"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeOpacity="0.8"
          className="animate-cctv-wave-1"
        />
        <path
          d="M23 6C24.7 7.6 25.5 9.7 25.5 12C25.5 14.3 24.7 16.4 23 18"
          stroke="#38bdf8"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeOpacity="0.5"
          className="animate-cctv-wave-2"
        />

        {/* Linear Gradient for Laser Scanning Beam */}
        <defs>
          <linearGradient
            id="cctvBeamGrad"
            x1="19"
            y1="11.2"
            x2="24"
            y2="11.2"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#38bdf8" stopOpacity="0.45" />
            <stop offset="1" stopColor="#0284c7" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {/* Floating Live REC Ping Dot Badge */}
      {showLiveDot && (
        <span className="absolute -top-1 -right-1 flex h-2 w-2 pointer-events-none">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#d4736d] opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#ba1a1a] ring-1 ring-white"></span>
        </span>
      )}
    </span>
  );
};
