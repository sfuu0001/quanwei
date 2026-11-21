import React from 'react';
import { sound } from '../../utils/audio';

export interface AnimatedButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  variant?: 'primary' | 'light' | 'dark' | 'success' | 'outline' | 'danger' | 'white';
  size?: 'xs' | 'sm' | 'md';
  showArrows?: boolean;
  leftIcon?: React.ReactNode;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

/**
 * AnimatedButton
 *
 * Implements the signature physics from user:
 * - Upright 2px corners, strictly no shape deformation
 * - Central .circle scales from center to paint background
 * - Kinetic arrow swap (arr-1 flies forward, arr-2 enters)
 * - Text shifts smoothly on hover with ease-out quint easing
 * - Active: tactile scale(0.94) with neon/emerald ring feedback
 */
export const AnimatedButton: React.FC<AnimatedButtonProps> = ({
  children,
  variant = 'primary',
  size = 'sm',
  showArrows = true,
  leftIcon,
  className = '',
  onClick,
  ...props
}) => {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    sound.playTick();
    if (onClick) onClick(e);
  };

  const getVariantClass = () => {
    switch (variant) {
      case 'primary':
        return 'animated-button-dark';
      case 'white':
        return 'animated-button-white';
      case 'dark':
        return 'animated-button-black';
      case 'success':
        return 'animated-button-emerald';
      case 'outline':
        return 'animated-button-outline';
      case 'danger':
        return 'animated-button-danger';
      case 'light':
      default:
        return '';
    }
  };

  const getSizeClass = () => {
    switch (size) {
      case 'xs':
        return 'animated-button-xs';
      case 'sm':
        return 'animated-button-sm';
      case 'md':
      default:
        return '';
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      style={{ borderRadius: '2px', ...props.style }}
      className={`animated-button rounded-[2px] whitespace-nowrap shrink-0 ${getVariantClass()} ${getSizeClass()} ${
        !showArrows ? 'animated-button-no-arrows' : ''
      } ${className}`}
      {...props}
    >
      {/* Arrow 2: Slides in from off-left (-25%) on hover */}
      {showArrows && (
        <svg
          className="arr-2"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path d="M16.1716 10.9999L10.8076 5.63589L12.2218 4.22168L20 11.9999L12.2218 19.778L10.8076 18.3638L16.1716 12.9999H4V10.9999H16.1716Z" />
        </svg>
      )}

      {/* Button Content: Slides right on hover with ease-out quint curve */}
      <span className="text flex items-center gap-1 justify-center whitespace-nowrap shrink-0">
        {leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>}
        <span className="whitespace-nowrap inline-block">{children}</span>
      </span>

      {/* Expanding Ripple Circle: Scales from center on hover */}
      <span className="circle" aria-hidden="true" />

      {/* Arrow 1: Starts visible on right and shoots forward off-screen on hover */}
      {showArrows && (
        <svg
          className="arr-1"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path d="M16.1716 10.9999L10.8076 5.63589L12.2218 4.22168L20 11.9999L12.2218 19.778L10.8076 18.3638L16.1716 12.9999H4V10.9999H16.1716Z" />
        </svg>
      )}
    </button>
  );
};

export default AnimatedButton;
