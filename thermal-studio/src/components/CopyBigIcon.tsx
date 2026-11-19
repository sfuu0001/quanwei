import React from 'react';
import { motion } from 'motion/react';

interface CopyIconProps {
  id: string;
  isActive: boolean;
  isHovered: boolean;
}

export const CopyBigIcon: React.FC<CopyIconProps> = ({ id, isActive, isHovered }) => {
  const strokeColor = isActive ? '#0f172a' : isHovered ? '#1e293b' : '#64748b';
  const fillColor = isActive ? '#0f172a' : isHovered ? '#1e293b' : '#64748b';
  const accentColor = isActive ? '#10b981' : '#3b82f6';

  // 悬停动态：轻微上浮与微缩放，容器高度严格锁定在外部 h-8 内，绝不增加外部容器高度
  const svgMotion = {
    scale: isHovered ? 1.08 : 1,
    y: isHovered ? -1.5 : 0,
    transition: isHovered
      ? { type: 'spring' as const, stiffness: 400, damping: 18 }
      : { duration: 0.2, ease: 'easeOut' as const },
  };

  // 路径绘制动画配置：悬停时触发 pathLength 从 0 到 1 的线条绘制效果
  const createPathAnim = (delaySec: number = 0) => ({
    animate: isHovered
      ? { pathLength: [0, 1], opacity: [0.3, 1] }
      : { pathLength: 1, opacity: 1 },
    transition: isHovered
      ? { duration: 0.5, ease: [0.16, 1, 0.3, 1] as const, delay: delaySec }
      : { duration: 0.2, ease: 'easeOut' as const },
  });

  switch (id) {
    case 'copy-1':
      // #1 堂食桌台联：极简现代餐桌与双茶盏
      return (
        <motion.svg
          animate={svgMotion}
          width="36"
          height="32"
          viewBox="0 0 36 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible select-none pointer-events-none"
        >
          {/* 桌面边缘厚度与主面板 */}
          <motion.path
            d="M4 11C4 9.89543 4.89543 9 6 9H30C31.1046 9 32 9.89543 32 11V13.5H4V11Z"
            stroke={strokeColor}
            strokeWidth="2.2"
            fill={isActive ? 'rgba(15, 23, 42, 0.08)' : 'transparent'}
            strokeLinejoin="round"
            {...createPathAnim(0)}
          />
          {/* 左桌脚 */}
          <motion.path
            d="M7 13.5L5 27H9L10.5 13.5"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            {...createPathAnim(0.08)}
          />
          {/* 右桌脚 */}
          <motion.path
            d="M29 13.5L31 27H27L25.5 13.5"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            {...createPathAnim(0.12)}
          />
          {/* 加强横档梁 */}
          <motion.line
            x1="9"
            y1="19"
            x2="27"
            y2="19"
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            {...createPathAnim(0.16)}
          />
          {/* 桌上双杯/餐具点缀 */}
          <motion.path
            d="M13 9V5.5C13 4.5 14 4.5 14.5 4.5"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="1.6"
            strokeLinecap="round"
            {...createPathAnim(0.22)}
          />
          <motion.path
            d="M22 9V6C22 5.2 23 5.2 23.5 5.2"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="1.6"
            strokeLinecap="round"
            {...createPathAnim(0.26)}
          />
        </motion.svg>
      );

    case 'copy-2':
      // #2 顾客自提联：牛皮纸自提袋与吊牌折痕
      return (
        <motion.svg
          animate={svgMotion}
          width="34"
          height="32"
          viewBox="0 0 34 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible select-none pointer-events-none"
        >
          {/* 双提绳弧度 */}
          <motion.path
            d="M12 10.5V6.5C12 4.2 14.2 2.5 17 2.5C19.8 2.5 22 4.2 22 6.5V10.5"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            {...createPathAnim(0)}
          />
          {/* 梯形纸袋外轮廓 */}
          <motion.path
            d="M6.5 10.5H27.5L24.5 28.5H9.5L6.5 10.5Z"
            stroke={strokeColor}
            strokeWidth="2.3"
            strokeLinejoin="round"
            fill={isActive ? 'rgba(15, 23, 42, 0.06)' : 'transparent'}
            {...createPathAnim(0.08)}
          />
          {/* 口部折缝横线 */}
          <motion.line
            x1="6.5"
            y1="10.5"
            x2="27.5"
            y2="10.5"
            stroke={strokeColor}
            strokeWidth="2.3"
            strokeLinecap="round"
            {...createPathAnim(0.14)}
          />
          {/* 袋身中心条码自提标签 */}
          <motion.rect
            x="12"
            y="15.5"
            width="10"
            height="7.5"
            rx="1"
            stroke={strokeColor}
            strokeWidth="1.4"
            strokeDasharray="1.5 1"
            {...createPathAnim(0.2)}
          />
          {/* 标签内部小条码 */}
          <motion.line
            x1="14.5"
            y1="18"
            x2="14.5"
            y2="21"
            stroke={strokeColor}
            strokeWidth="1.2"
            {...createPathAnim(0.24)}
          />
          <motion.line
            x1="17"
            y1="18"
            x2="17"
            y2="21"
            stroke={strokeColor}
            strokeWidth="1.4"
            {...createPathAnim(0.27)}
          />
          <motion.line
            x1="19.5"
            y1="18"
            x2="19.5"
            y2="21"
            stroke={strokeColor}
            strokeWidth="1.2"
            {...createPathAnim(0.3)}
          />
        </motion.svg>
      );

    case 'copy-3':
      // #3 专送外卖联：配送摩托与保温暖箱
      return (
        <motion.svg
          animate={svgMotion}
          width="36"
          height="32"
          viewBox="0 0 36 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible select-none pointer-events-none"
        >
          {/* 龙头车把与挡风斜梁 */}
          <motion.path
            d="M12 13H20L23.5 7H27"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            {...createPathAnim(0)}
          />
          {/* 后置加厚保温外卖箱 */}
          <motion.rect
            x="7"
            y="8.5"
            width="8"
            height="8.5"
            rx="1.5"
            stroke={strokeColor}
            strokeWidth="2.2"
            fill={isActive ? 'rgba(15, 23, 42, 0.08)' : 'transparent'}
            {...createPathAnim(0.08)}
          />
          {/* 外卖箱搭扣线 */}
          <motion.line
            x1="7"
            y1="12"
            x2="15"
            y2="12"
            stroke={strokeColor}
            strokeWidth="1.6"
            {...createPathAnim(0.14)}
          />
          {/* 前轮与轮毂 */}
          <motion.circle
            cx="26"
            cy="23"
            r="4.5"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="2.4"
            {...createPathAnim(0.18)}
          />
          {/* 后轮与轮毂 */}
          <motion.circle
            cx="10"
            cy="23"
            r="4.5"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="2.4"
            {...createPathAnim(0.22)}
          />
          {/* 前避震斜叉 */}
          <motion.line
            x1="20"
            y1="13"
            x2="26"
            y2="23"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            {...createPathAnim(0.26)}
          />
          {/* 踏板下连杆 */}
          <motion.line
            x1="14.5"
            y1="23"
            x2="21.5"
            y2="23"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            {...createPathAnim(0.3)}
          />
        </motion.svg>
      );

    case 'copy-4':
      // #4 档口拆单联：商用双门立式冷柜与数显温控
      return (
        <motion.svg
          animate={svgMotion}
          width="32"
          height="34"
          viewBox="0 0 32 34"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible select-none pointer-events-none"
        >
          {/* 冰箱主外框架 */}
          <motion.rect
            x="5.5"
            y="3.5"
            width="21"
            height="27"
            rx="2.5"
            stroke={strokeColor}
            strokeWidth="2.3"
            fill={isActive ? 'rgba(15, 23, 42, 0.05)' : 'transparent'}
            {...createPathAnim(0)}
          />
          {/* 上下门水平密闭胶条线 */}
          <motion.line
            x1="5.5"
            y1="15"
            x2="26.5"
            y2="15"
            stroke={strokeColor}
            strokeWidth="2.2"
            {...createPathAnim(0.08)}
          />
          {/* 上门管状拉手 */}
          <motion.line
            x1="9"
            y1="7.5"
            x2="9"
            y2="11.5"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            {...createPathAnim(0.14)}
          />
          {/* 下门管状拉手 */}
          <motion.line
            x1="9"
            y1="18.5"
            x2="9"
            y2="24.5"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            {...createPathAnim(0.2)}
          />
          {/* 上门温度数显窗 */}
          <motion.rect
            x="14"
            y="6.5"
            width="9"
            height="4"
            rx="0.8"
            stroke={strokeColor}
            strokeWidth="1.2"
            fill={isActive ? 'rgba(15, 23, 42, 0.08)' : 'transparent'}
            {...createPathAnim(0.24)}
          />
          {/* 下部散热格栅微孔 */}
          <motion.line
            x1="14"
            y1="25.5"
            x2="23"
            y2="25.5"
            stroke={strokeColor}
            strokeWidth="1.4"
            strokeLinecap="round"
            {...createPathAnim(0.28)}
          />
        </motion.svg>
      );

    case 'copy-5':
      // #5 传菜复核总联：顶夹与复核双折勾清单
      return (
        <motion.svg
          animate={svgMotion}
          width="34"
          height="32"
          viewBox="0 0 34 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible select-none pointer-events-none"
        >
          {/* 顶部长票据压夹 */}
          <motion.path
            d="M12 4.5H22V7.5H12V4.5Z"
            stroke={strokeColor}
            strokeWidth="1.8"
            fill={isActive ? 'rgba(15, 23, 42, 0.12)' : 'transparent'}
            strokeLinejoin="round"
            {...createPathAnim(0)}
          />
          {/* 上部复核加粗勾 */}
          <motion.path
            d="M5.5 12.5L10 17L17 9.5"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            {...createPathAnim(0.08)}
          />
          {/* 上部菜品对齐横线 */}
          <motion.line
            x1="20.5"
            y1="13.5"
            x2="29.5"
            y2="13.5"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            {...createPathAnim(0.14)}
          />
          {/* 下部复核加粗勾 */}
          <motion.path
            d="M5.5 21.5L10 26L17 18.5"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            {...createPathAnim(0.2)}
          />
          {/* 下部菜品对齐横线 */}
          <motion.line
            x1="20.5"
            y1="22.5"
            x2="29.5"
            y2="22.5"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            {...createPathAnim(0.26)}
          />
        </motion.svg>
      );

    case 'copy-6':
      // #6 交接班对账联：顶部切纸齿纹小票纸卷与核算清单
      return (
        <motion.svg
          animate={svgMotion}
          width="32"
          height="34"
          viewBox="0 0 32 34"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible select-none pointer-events-none"
        >
          {/* 矩形收据轮廓与经典底部撕纸齿纹 */}
          <motion.path
            d="M6 5.5H26V27.5L23 25.5L20 27.5L16 25.5L12 27.5L9 25.5L6 27.5V5.5Z"
            stroke={strokeColor}
            strokeWidth="2.3"
            strokeLinejoin="round"
            fill={isActive ? 'rgba(15, 23, 42, 0.05)' : 'transparent'}
            {...createPathAnim(0)}
          />
          {/* 顶部标题加粗通栏条 */}
          <motion.line
            x1="10"
            y1="10"
            x2="22"
            y2="10"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            {...createPathAnim(0.08)}
          />
          {/* 明细清单线 1 */}
          <motion.line
            x1="10"
            y1="14.5"
            x2="22"
            y2="14.5"
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            {...createPathAnim(0.14)}
          />
          {/* 明细清单线 2 */}
          <motion.line
            x1="10"
            y1="18"
            x2="22"
            y2="18"
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            {...createPathAnim(0.2)}
          />
          {/* 底部合计总账双线/加粗线 */}
          <motion.line
            x1="10"
            y1="21.5"
            x2="22"
            y2="21.5"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            {...createPathAnim(0.26)}
          />
        </motion.svg>
      );

    case 'copy-7':
    default:
      // #7 硬件自检诊断联：斜向45°工业精密扳手与自检脉冲
      return (
        <motion.svg
          animate={svgMotion}
          width="34"
          height="34"
          viewBox="0 0 34 34"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible select-none pointer-events-none"
        >
          {/* 45度斜向重型开口扳手主体 */}
          <motion.path
            d="M25 6.5C23.2 4.7 20.4 4.3 18.2 5.5L20.8 8.1L19.4 10.9L16.6 9.5C15.4 11.7 15.8 14.5 17.6 16.3L9.5 24.4C8.6 25.3 8.6 26.7 9.5 27.6C10.4 28.5 11.8 28.5 12.7 27.6L20.8 19.5C22.6 21.3 25.4 21.7 27.6 20.5L26.2 17.7L29 16.3L31.6 18.9C32.8 16.7 32.4 13.9 30.6 12.1C29.2 10.7 27.3 9.4 25 6.5Z"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={isActive ? 'rgba(15, 23, 42, 0.08)' : 'transparent'}
            {...createPathAnim(0)}
          />
          {/* 扳手握柄防滑肋线 */}
          <motion.line
            x1="12.5"
            y1="21.5"
            x2="15.5"
            y2="24.5"
            stroke={isHovered ? accentColor : strokeColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            {...createPathAnim(0.12)}
          />
          {/* 尾部挂孔 */}
          <motion.circle
            cx="11"
            cy="26"
            r="1.4"
            fill={fillColor}
            {...createPathAnim(0.18)}
          />
          {/* 诊断硬件传感器信号波纹 (微型脉冲点缀) */}
          <motion.path
            d="M4 10L6.5 7.5L8.5 12L10.5 9.5"
            stroke={isHovered ? accentColor : 'transparent'}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            {...createPathAnim(0.24)}
          />
        </motion.svg>
      );
  }
};
