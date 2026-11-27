import React from 'react';
import {
  MapPin,
  Mic,
  Radio,
  Camera,
  Zap,
  RefreshCw,
  Wifi,
  WifiOff,
  Clock,
  Sparkles,
  SlidersHorizontal,
  Flame,
  Snowflake,
  ShieldAlert
} from 'lucide-react';

interface DynamicIconProps {
  className?: string;
  size?: number;
  active?: boolean;
}

/**
 * 1. 定位 / GPS / 泊位动态图标 (DynamicGpsBeacon)
 * 外扩型雷达扩散波纹 (`animate-ping`)、高透雷达光晕与实时锁位定位信标微绿灯
 */
export function DynamicGpsBeacon({ className = '', size = 16, active = true }: DynamicIconProps) {
  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`} style={{ width: size + 8, height: size + 8 }}>
      {active && (
        <>
          <span className="absolute inset-0 rounded-full bg-[#4d7a45]/25 animate-ping" />
          <span className="absolute inset-1 rounded-full bg-[#7fae76]/20 blur-[1px]" />
        </>
      )}
      <MapPin className={`relative z-10 transition-colors ${active ? 'text-[#2b593f]' : 'text-[#A8A6A1]'}`} style={{ width: size, height: size }} />
      {active && (
        <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#4d7a45] ring-2 ring-white animate-pulse z-20" />
      )}
    </div>
  );
}

/**
 * 2. 对讲 / 语音 / 叫号广播均衡器 (DynamicAudioWave)
 * 4柱交错跳动音频柱状波形 (`Audio Wave Equalizer`) 与无线电波涟漪
 */
export function DynamicAudioWave({ className = '', active = true }: { className?: string; active?: boolean }) {
  return (
    <div className={`inline-flex items-center justify-center gap-[2.5px] h-4 shrink-0 px-1 ${className}`}>
      <span
        className={`w-[2.5px] rounded-full transition duration-slow ${
          active ? 'bg-[#c26d00] animate-pulse' : 'bg-[#D3D1CB] h-1.5'
        }`}
        style={{
          height: active ? '12px' : '4px',
          animationDuration: '0.65s',
          animationDelay: '0ms'
        }}
      />
      <span
        className={`w-[2.5px] rounded-full transition duration-slow ${
          active ? 'bg-[#a85b00] animate-pulse' : 'bg-[#D3D1CB] h-2'
        }`}
        style={{
          height: active ? '16px' : '6px',
          animationDuration: '0.8s',
          animationDelay: '150ms'
        }}
      />
      <span
        className={`w-[2.5px] rounded-full transition duration-slow ${
          active ? 'bg-[#c26d00] animate-pulse' : 'bg-[#D3D1CB] h-1.5'
        }`}
        style={{
          height: active ? '14px' : '5px',
          animationDuration: '0.7s',
          animationDelay: '300ms'
        }}
      />
      <span
        className={`w-[2.5px] rounded-full transition duration-slow ${
          active ? 'bg-[#a85b00] animate-pulse' : 'bg-[#D3D1CB] h-1'
        }`}
        style={{
          height: active ? '10px' : '3px',
          animationDuration: '0.9s',
          animationDelay: '75ms'
        }}
      />
    </div>
  );
}

/**
 * 3. 拍照 / 出餐验真 / 存证快门微动 (DynamicCameraShutter)
 * 光学镜头对焦框微动、光圈快门动态微旋与高辨识度闪光微标
 */
export function DynamicCameraShutter({ className = '', size = 16, triggered = false }: { className?: string; size?: number; triggered?: boolean }) {
  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`} style={{ width: size + 6, height: size + 6 }}>
      {/* 光学对焦角标 */}
      <span className="absolute inset-0 rounded border border-dashed border-[#4d7a45]/40 pointer-events-none transition-transform duration-slow scale-95 group-hover:scale-105" />
      <Camera
        className={`relative z-10 transition-transform ${triggered ? 'animate-aperture-twist text-[#2b593f]' : 'text-[#5A5854]'}`}
        style={{ width: size, height: size }}
      />
      {triggered && (
        <Sparkles className="absolute -top-1 -right-1 w-3 h-3 text-[#c26d00] animate-ping z-20" />
      )}
    </div>
  );
}

/**
 * 4. 催单 / 督办 / 紧急工单频闪 (DynamicEmergencyStrobe)
 * 高危心跳频闪脉冲 (`Emergency Strobe Pulse`) 与电气闪电加急微标
 */
export function DynamicEmergencyStrobe({ className = '', size = 15, active = true }: DynamicIconProps) {
  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`} style={{ width: size + 6, height: size + 6 }}>
      {active && (
        <span className="absolute inset-0 rounded-full bg-[#ba1a1a]/20 animate-emergency-strobe" />
      )}
      <Zap
        className={`relative z-10 transition-colors ${active ? 'text-[#a01616] animate-bounce' : 'text-[#A8A6A1]'}`}
        style={{ width: size, height: size, animationDuration: '1.2s' }}
      />
      {active && (
        <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#a01616] animate-ping z-20" />
      )}
    </div>
  );
}

/**
 * 5. 换餐 / 报备 / 异常双向流转 (DynamicBiDirectionFlow)
 * 双向交互旋动流转徽记与实时状态响应
 */
export function DynamicBiDirectionFlow({ className = '', size = 15, rotating = true }: { className?: string; size?: number; rotating?: boolean }) {
  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`} style={{ width: size + 6, height: size + 6 }}>
      <RefreshCw
        className={`transition-colors ${rotating ? 'animate-spin text-[#3f4a5b]' : 'text-[#A8A6A1]'}`}
        style={{ width: size, height: size, animationDuration: '3s' }}
      />
    </div>
  );
}

/**
 * 6. 离线韧性 / 动态天线波纹 (DynamicAntennaRadar)
 * 动态天线波纹与时间轴回卷刻度
 */
export function DynamicAntennaRadar({ className = '', size = 16, online = true }: { className?: string; size?: number; online?: boolean }) {
  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`} style={{ width: size + 8, height: size + 8 }}>
      {online ? (
        <>
          <span className="absolute inset-0 rounded-full bg-[#1c5598]/20 animate-antenna-ping" />
          <Wifi className="relative z-10 text-[#1a4d88]" style={{ width: size, height: size }} />
          <span className="absolute bottom-0 right-0 w-1.5 h-1.5 rounded-full bg-[#4d7a45] ring-1 ring-white" />
        </>
      ) : (
        <>
          <WifiOff className="relative z-10 text-[#A8A6A1]" style={{ width: size, height: size }} />
          <span className="absolute bottom-0 right-0 w-1.5 h-1.5 rounded-full bg-[#c26d00] ring-1 ring-white animate-pulse" />
        </>
      )}
    </div>
  );
}

/**
 * 7. 冷热温控保鲜动态微标 (DynamicThermalIndicator)
 * 恒温加热保暖 / 超低温冷链保鲜监控
 */
export function DynamicThermalIndicator({
  mode = 'warm',
  temperature = 65,
  alert = false
}: {
  mode?: 'warm' | 'cold';
  temperature?: number;
  alert?: boolean;
}) {
  const isWarm = mode === 'warm';
  return (
    <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border transition-colors shrink-0 ${
      alert
        ? 'bg-[#fdf0ef] border-[#e5aba6] text-[#881313] animate-emergency-strobe'
        : isWarm
        ? 'bg-[#fdf6e3]/90 border-[#ecd9a8]/90 text-[#8f4d00]'
        : 'bg-[#eef3fa]/90 border-[#c9d8ec]/90 text-[#174578]'
    }`}>
      {alert ? (
        <ShieldAlert className="w-3.5 h-3.5 text-[#a01616] animate-bounce" />
      ) : isWarm ? (
        <Flame className="w-3.5 h-3.5 text-[#c26d00] animate-pulse" />
      ) : (
        <Snowflake className="w-3.5 h-3.5 text-[#1c5598] animate-spin-slow" />
      )}
      <span className="tracking-tight">{temperature}°C {isWarm ? '恒温保温' : '保鲜冷链'}</span>
    </div>
  );
}
