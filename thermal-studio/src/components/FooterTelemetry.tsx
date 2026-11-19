import React, { useState, useEffect } from 'react';

export const FooterTelemetry: React.FC = () => {
  const [temp, setTemp] = useState(38.2);
  const [ram, setRam] = useState(3.2);

  // Subtle telemetry jitter to feel like real living hardware
  useEffect(() => {
    const timer = setInterval(() => {
      setTemp((prev) => +(38.0 + Math.random() * 0.5).toFixed(1));
      setRam((prev) => +(3.1 + Math.random() * 0.2).toFixed(1));
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  return (
    <footer className="mt-auto px-4 py-2 bg-white">
      <div className="max-w-[1920px] mx-auto bg-white border border-slate-200/90 rounded-2xl px-4 py-2 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-slate-500 shadow-2xs">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>
              STATUS: <strong className="text-slate-800 font-semibold">BUFFER IDLE</strong>
            </span>
          </span>
          <span>
            DENSITY: <strong className="text-slate-800 font-semibold">8 DOTS/MM (203 DPI)</strong>
          </span>
          <span>
            PRINTHEAD: <strong className="text-slate-800 font-semibold">{temp}°C NORMAL</strong>
          </span>
          <span>
            RAM BUFFER: <strong className="text-slate-800 font-semibold">{ram} MB / 8.0 MB</strong>
          </span>
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          <span>
            ENCODING: <strong className="text-slate-800 font-semibold">GB18030 / ESC-POS</strong>
          </span>
          <span>
            POS: <strong className="text-slate-800 font-semibold">X:0 Y:384</strong>
          </span>
          <span>
            CUTTER: <strong className="text-slate-800 font-semibold">PARTIAL CUT READY</strong>
          </span>
        </div>
      </div>
    </footer>
  );
};
