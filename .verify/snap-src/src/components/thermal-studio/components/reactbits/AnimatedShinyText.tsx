import React from 'react';
import { motion } from 'motion/react';

interface AnimatedShinyTextProps {
  children: React.ReactNode;
  className?: string;
  shimmerWidth?: number;
}

/**
 * AnimatedShinyText from React Bits (https://reactbits.dev/components/animated-shiny-text)
 */
export const AnimatedShinyText: React.FC<AnimatedShinyTextProps> = ({
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex animate-shimmer bg-clip-text text-transparent bg-[linear-gradient(110deg,#111827,45%,#9ca3af,55%,#111827)] bg-[length:250%_100%] ${className}`}
    >
      {children}
    </span>
  );
};
