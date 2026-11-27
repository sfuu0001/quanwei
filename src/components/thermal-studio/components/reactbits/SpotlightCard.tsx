import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  tilt?: boolean;
  id?: string;
}

/**
 * SpotlightCard from React Bits (https://reactbits.dev/components/spotlight-card)
 * Enhanced with 3D tilt physics & radial spotlight reflection
 */
export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  spotlightColor = 'rgba(0, 0, 0, 0.05)',
  tilt = false,
  id,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);

  // 3D tilt motion values
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const rotateXSpring = useSpring(useTransform(y, [-0.5, 0.5], [4, -4]), {
    stiffness: 300,
    damping: 30,
  });
  const rotateYSpring = useSpring(useTransform(x, [-0.5, 0.5], [-4, 4]), {
    stiffness: 300,
    damping: 30,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    setPosition({ x: mouseX, y: mouseY });
    setOpacity(1);

    if (tilt) {
      x.set((mouseX / rect.width) - 0.5);
      y.set((mouseY / rect.height) - 0.5);
    }
  };

  const handleMouseLeave = () => {
    setOpacity(0);
    if (tilt) {
      x.set(0);
      y.set(0);
    }
  };

  return (
    <motion.div
      ref={cardRef}
      id={id}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={tilt ? { rotateX: rotateXSpring, rotateY: rotateYSpring, transformStyle: 'preserve-3d' } : undefined}
      className={`relative rounded-2xl border border-[#E2E2DF]/90 bg-white shadow-xs transition-shadow duration-slow hover:shadow-md overflow-hidden ${className}`}
    >
      {/* React Bits dynamic spotlight radial gradient reflection */}
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-slow ease-out z-10"
        style={{
          opacity,
          background: `radial-gradient(500px circle at ${position.x}px ${position.y}px, ${spotlightColor}, transparent 70%)`,
        }}
      />
      <div className="relative z-20 h-full flex flex-col">{children}</div>
    </motion.div>
  );
};
