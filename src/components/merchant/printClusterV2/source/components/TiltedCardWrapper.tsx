import React, { useState, useRef, useCallback } from 'react';

interface TiltedCardWrapperProps {
  children: React.ReactNode;
  enabled?: boolean;
  maxTilt?: number; // Maximum rotation in degrees (e.g. 8 - 12)
  scaleOnHover?: number; // Scale factor on hover (e.g. 1.02)
  showGlare?: boolean; // Dynamic specular glare highlight
  className?: string;
}

export const TiltedCardWrapper: React.FC<TiltedCardWrapperProps> = ({
  children,
  enabled = true,
  maxTilt = 9,
  scaleOnHover = 1.02,
  showGlare = true,
  className = '',
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [transformStyle, setTransformStyle] = useState<React.CSSProperties>({});
  const [glareStyle, setGlareStyle] = useState<React.CSSProperties>({ opacity: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!enabled || !cardRef.current) return;

      const rect = cardRef.current.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;

      // Mouse position normalized between -0.5 and 0.5
      const mouseX = (e.clientX - rect.left) / width - 0.5;
      const mouseY = (e.clientY - rect.top) / height - 0.5;

      const rotateX = -mouseY * maxTilt * 2;
      const rotateY = mouseX * maxTilt * 2;

      setTransformStyle({
        transform: `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(
          2
        )}deg) scale3d(${scaleOnHover}, ${scaleOnHover}, 1)`,
        transition: 'transform 0.1s ease-out',
      });

      if (showGlare) {
        // Calculate glare position & angle
        const glareX = (mouseX + 0.5) * 100;
        const glareY = (mouseY + 0.5) * 100;
        const angle = Math.atan2(mouseY, mouseX) * (180 / Math.PI) + 90;

        setGlareStyle({
          opacity: 0.18,
          background: `radial-gradient(circle 320px at ${glareX}% ${glareY}%, rgba(255, 255, 255, 0.45) 0%, rgba(255, 255, 255, 0) 80%)`,
          transition: 'opacity 0.2s ease',
        });
      }
    },
    [enabled, maxTilt, scaleOnHover, showGlare]
  );

  const handleMouseEnter = () => {
    if (!enabled) return;
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    if (!enabled) return;
    setIsHovered(false);
    // Smoothly settle back to neutral resting state
    setTransformStyle({
      transform: 'perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
      transition: 'transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)',
    });
    setGlareStyle({
      opacity: 0,
      transition: 'opacity 0.4s ease',
    });
  };

  if (!enabled) {
    return <div className={`h-full ${className}`}>{children}</div>;
  }

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        transformStyle: 'preserve-3d',
        filter: 'none',
        ...transformStyle,
      }}
      className={`relative h-full transform-gpu will-change-transform ${className}`}
    >
      {children}

      {/* Dynamic Specular Glare Reflection Layer */}
      {showGlare && (
        <div
          style={glareStyle}
          className="absolute inset-0 pointer-events-none rounded-[3px] z-30 transition-opacity duration-slow"
        />
      )}
    </div>
  );
};
