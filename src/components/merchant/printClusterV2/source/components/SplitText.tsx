import React, { useEffect, useState, useRef } from 'react';

export interface SplitTextProps {
  text: string;
  className?: string;
  delay?: number; // Per-character stagger in milliseconds
  initialDelay?: number; // Initial wait before animation begins
  animationFrom?: { opacity: number; transform: string };
  animationTo?: { opacity: number; transform: string };
  easing?: string;
  splitBy?: 'chars' | 'words';
  onLetterAnimationComplete?: () => void;
}

export const SplitText: React.FC<SplitTextProps> = ({
  text,
  className = '',
  delay = 30,
  initialDelay = 100,
  animationFrom = { opacity: 0, transform: 'translate3d(0, 24px, 0)' },
  animationTo = { opacity: 1, transform: 'translate3d(0, 0, 0)' },
  easing = 'cubic-bezier(0.16, 1, 0.3, 1)',
  splitBy = 'chars',
  onLetterAnimationComplete,
}) => {
  const [animatedLetters, setAnimatedLetters] = useState<boolean[]>([]);
  const hasCompletedRef = useRef(false);

  // Split text into tokens: characters or words
  const tokens = React.useMemo(() => {
    if (splitBy === 'words') {
      return text.split(' ');
    }
    // Chars mode: split into individual characters
    return text.split('');
  }, [text, splitBy]);

  useEffect(() => {
    // Reset state on initial mount or when text changes (first load or refresh)
    setAnimatedLetters(new Array(tokens.length).fill(false));
    hasCompletedRef.current = false;

    const timeoutIds: number[] = [];

    tokens.forEach((_, idx) => {
      const timeoutId = window.setTimeout(() => {
        setAnimatedLetters((prev) => {
          const next = [...prev];
          next[idx] = true;
          return next;
        });

        // Check if the final letter completed
        if (idx === tokens.length - 1 && !hasCompletedRef.current) {
          hasCompletedRef.current = true;
          if (onLetterAnimationComplete) {
            onLetterAnimationComplete();
          }
        }
      }, initialDelay + idx * delay);

      timeoutIds.push(timeoutId);
    });

    return () => {
      timeoutIds.forEach((id) => window.clearTimeout(id));
    };
  }, [tokens, delay, initialDelay, onLetterAnimationComplete]);

  return (
    <span
      className={`inline-block overflow-hidden leading-tight ${className}`}
      aria-label={text}
    >
      {tokens.map((token, index) => {
        const isAnimated = animatedLetters[index] ?? false;
        const currentStyle = isAnimated ? animationTo : animationFrom;

        return (
          <span
            key={`${token}-${index}`}
            style={{
              display: 'inline-block',
              opacity: currentStyle.opacity,
              transform: currentStyle.transform,
              transition: `opacity 0.45s ${easing}, transform 0.45s ${easing}`,
              willChange: 'transform, opacity',
              whiteSpace: token === ' ' ? 'pre' : 'normal',
            }}
          >
            {token === ' ' ? '\u00A0' : token}
            {splitBy === 'words' && index < tokens.length - 1 ? '\u00A0' : ''}
          </span>
        );
      })}
    </span>
  );
};
