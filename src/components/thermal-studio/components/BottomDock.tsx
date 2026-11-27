import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { printerAudio } from '../utils/audio';

export interface DockItemData {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  badge?: string;
  active?: boolean;
  onClick: () => void;
}

interface DockProps {
  items: DockItemData[];
  activeId: string | null;
  isOpen: boolean;
}

const BASE_SIZE = 52;
const DISTANCE_THRESHOLD = 150;
const MAGNIFIED_SIZE = 64;

function PureIconDockItem({
  item,
  mouseX,
  isActive,
}: {
  item: DockItemData;
  mouseX: ReturnType<typeof useMotionValue<number>>;
  isActive: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);

  // Distance from cursor to item center
  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return val - bounds.x - bounds.width / 2;
  });

  // Calculate dynamic width and height magnification
  const sizeTransform = useTransform(
    distance,
    [-DISTANCE_THRESHOLD, 0, DISTANCE_THRESHOLD],
    [BASE_SIZE, MAGNIFIED_SIZE, BASE_SIZE]
  );

  const iconSizeTransform = useTransform(
    distance,
    [-DISTANCE_THRESHOLD, 0, DISTANCE_THRESHOLD],
    [22, 28, 22]
  );

  const yTransform = useTransform(
    distance,
    [-DISTANCE_THRESHOLD, 0, DISTANCE_THRESHOLD],
    [0, -4, 0]
  );

  const size = useSpring(sizeTransform, { mass: 0.1, stiffness: 220, damping: 14 });
  const iconSize = useSpring(iconSizeTransform, { mass: 0.1, stiffness: 220, damping: 14 });
  const y = useSpring(yTransform, { mass: 0.1, stiffness: 220, damping: 14 });

  return (
    <motion.div
      ref={ref}
      style={{ width: size, height: size, y }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={() => {
        printerAudio.playBeep();
        item.onClick();
      }}
      className={`group relative rounded-2xl cursor-pointer select-none flex items-center justify-center shrink-0 shadow-2xs transition duration-normal active:scale-95 ${
        isActive
          ? 'bg-[#F6F6F4] text-[#111827] border-2 border-[#A8A6A1] shadow-xs ring-2 ring-[#E2E2DF]'
          : 'bg-white hover:bg-[#FCFCFB] text-[#71767B] border border-[#E2E2DF] hover:border-[#D3D1CB] hover:text-[#111827]'
      }`}
    >
      {/* Design Token Tooltip - Top popover */}
      {isHovered && (
        <div className="absolute -top-11 left-1/2 -translate-x-1/2 px-2.5 py-1 bg-[#37352F] text-white tabular-nums text-[10px] rounded-md shadow-lg pointer-events-none whitespace-nowrap z-50 flex flex-col items-center leading-tight">
          <span className="font-bold flex items-center gap-1">
            {item.title}
            {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#7fae76]"></span>}
          </span>
          <span className="text-[9px] text-[#D3D1CB]">{item.subtitle}</span>
          <div className="w-1.5 h-1.5 bg-[#37352F] rotate-45 absolute -bottom-0.5"></div>
        </div>
      )}

      {/* Pure Icon with Hover Micro-Animation & Silent Rest */}
      <motion.span
        style={{ fontSize: iconSize }}
        animate={
          isHovered
            ? {
                scale: [1, 1.18, 1.12],
                rotate: [0, -6, 6, 0],
                transition: { duration: 0.35, ease: 'easeOut' },
              }
            : {
                scale: 1,
                rotate: 0,
                transition: { duration: 0.25, ease: 'easeInOut' },
              }
        }
        className="material-symbols-outlined leading-none select-none inline-block origin-center transform-gpu"
      >
        {item.icon}
      </motion.span>

      {/* Active state indicator pointer at the bottom edge */}
      {isActive && (
        <motion.div
          layoutId="active-dock-indicator"
          className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#5A5854]"
        />
      )}

      {/* Top-right badge pill */}
      {item.badge && (
        <span
          className={`absolute -top-1.5 -right-1.5 tabular-nums text-[9px] font-bold px-1.5 py-0.2 rounded-full border shadow-2xs ${
            isActive
              ? 'bg-[#E2E2DF] text-[#37352F] border-[#D3D1CB]'
              : 'bg-[#F6F6F4] text-[#5A5854] border-[#E2E2DF]'
          }`}
        >
          {item.badge}
        </span>
      )}
    </motion.div>
  );
}

export const BottomDockBar: React.FC<DockProps> = ({ items, activeId, isOpen }) => {
  const mouseX = useMotionValue(Infinity);

  return (
    <div
      onMouseMove={(e) => mouseX.set(e.pageX)}
      onMouseLeave={() => mouseX.set(Infinity)}
      className="flex items-center gap-3 p-1.5 bg-white/95 backdrop-blur-md rounded-2xl border border-[#E2E2DF]/90 shadow-[0_4px_24px_rgba(0,0,0,0.06)] transition"
    >
      {items.map((item) => (
        <PureIconDockItem
          key={item.id}
          item={item}
          mouseX={mouseX}
          isActive={isOpen && item.id === activeId}
        />
      ))}
    </div>
  );
};
