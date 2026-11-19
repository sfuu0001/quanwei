/**
 * 排版协议渲染器 (WYSIWYG 舞台)
 * ---------------------------------------------------------------------------
 * 直接渲染**送往打印桥的同一份 `BridgeLayoutLine[]`**，而不是另写一套 CSS 假票。
 * 于是：屏幕上看到的版式 = 纸面版式（同源同几何），且每个元素天然带 key 可点击选中，
 * 支撑「点击画面元素 → 细调字号/行距/加粗/对齐/隐藏 → 实时生效」。
 */
import React from 'react';
import type { BridgeLayoutLine, BridgePrintStyle } from '../../../utils/localPrintBridge';

interface ReceiptLinePreviewProps {
  lines: BridgeLayoutLine[];
  style: BridgePrintStyle;
  fontFamilyCss: string;
  paperPx: number;
  printableMm: number;
  deadPct: number;
  padLeftPct: number;
  padRightPct: number;
  editable: boolean;
  selectedKey: string | null;
  onSelect: (key: string) => void;
  overrideKeys?: Record<string, boolean>;
}

export const ReceiptLinePreview: React.FC<ReceiptLinePreviewProps> = ({
  lines,
  style,
  fontFamilyCss,
  paperPx,
  printableMm,
  deadPct,
  padLeftPct,
  padRightPct,
  editable,
  selectedKey,
  onSelect,
  overrideKeys
}) => {
  const paperWidthMm = style.paperWidthMm;
  const spacing = style.lineSpacing === 'compact' ? 1.25 : style.lineSpacing === 'relaxed' ? 1.6 : 1.4;
  const basePt = style.fontSizePt;

  // 203dpi 像素 → CSS 像素（保持与纸面同一比例）
  const cssPerMm = paperPx / paperWidthMm;
  const px203 = (v: number) => (v / 203) * 25.4 * cssPerMm;

  const sel = (key: string) => (selectedKey === key ? 'ring-1 ring-emerald-500/70 ring-offset-0' : '');

  const renderQr = (matrix: number[][], qrScale = 4, key?: string) => {
    const n = matrix.length;
    const side = px203(n * qrScale);
    return (
      <div key={key} className={`flex justify-center py-0.5 rounded ${sel(key || '')}`}>
        <svg viewBox={`0 0 ${n} ${n}`} style={{ width: side, height: side }} shapeRendering="crispEdges">
          <rect width={n} height={n} fill="#ffffff" />
          {matrix.map((row, r) =>
            row.map((v, c) => (v ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#000000" /> : null))
          )}
        </svg>
      </div>
    );
  };

  const renderText = (text: string, opts: { align?: string; bold?: boolean; size?: number; lh?: number; muted?: boolean }) => {
    const pt = basePt * (opts.size ?? 1);
    const lineHeight = spacing * (opts.lh ?? 1);
    return text.split('\n').map((seg, i) => (
      <div
        key={i}
        style={{
          fontSize: `${pt}pt`,
          lineHeight,
          fontWeight: opts.bold ? 800 : 400,
          textAlign: (opts.align as any) || 'left',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word'
        }}
      >
        {seg}
      </div>
    ));
  };

  return (
    <div
      className="relative w-full bg-[#fffffb] border border-neutral-300/80 rounded-b-sm shadow-xl shadow-neutral-950/10"
      style={{ maxWidth: `${paperPx}px` }}
    >
      {/* 非打印区 */}
      {deadPct > 0.1 && (
        <div
          className="absolute top-0 bottom-0 right-0 z-10 pointer-events-none border-l border-dashed border-rose-300"
          style={{
            width: `${deadPct}%`,
            background: 'repeating-linear-gradient(45deg, rgba(244,63,94,0.10) 0 3px, rgba(244,63,94,0) 3px 7px)'
          }}
          title={`非打印区 ${(paperWidthMm - printableMm).toFixed(1)}mm：热敏头物理打不到`}
        />
      )}
      <div className="absolute top-0 left-0 right-0 h-1 bg-neutral-200/50 border-b border-dashed border-neutral-300/80" />

      <div
        className="text-neutral-900"
        style={{
          fontFamily: fontFamilyCss,
          paddingLeft: `${padLeftPct}%`,
          paddingRight: `${padRightPct}%`,
          paddingTop: `${style.marginTopMm * 2 + 12}px`,
          paddingBottom: `${style.marginBottomMm * 2 + 16}px`
        }}
      >
        {lines.map((ln, index) => {
          // key 优先级：显式 key > 编译器 nodeId（设计器结构树行） > 序号
          const key = ln.key || (ln as { nodeId?: string }).nodeId || `#${index}`;
          const sizeMul = ln.size ?? 1;
          const lh = ln.lh ?? 1;
          const blockPt = basePt * sizeMul;
          const blockPx = (blockPt * 96) / 72;
          const clickable = editable;

          const shell = (children: React.ReactNode, extra = '') => (
            <div
              key={key}
              data-element-key={key}
              onClick={clickable ? () => onSelect(key) : undefined}
              className={`rounded transition-shadow ${clickable ? 'cursor-pointer hover:ring-1 hover:ring-emerald-300' : ''} ${sel(key)} ${
                overrideKeys?.[key] ? 'outline-dotted outline-1 outline-amber-400/70' : ''
              } ${extra}`}
            >
              {children}
            </div>
          );

          // ---- 分割线 ----
          if (ln.rule) {
            const w = Math.max(1, px203(1.2 * (ln.w ?? 1)));
            const style2 = ln.rule === 'dashed' ? 'dashed' : 'solid';
            if (ln.rule === 'double') {
              return shell(
                <div style={{ height: blockPx * 0.75 }}>
                  <div style={{ borderTop: `${w}px solid #000`, marginTop: blockPx * 0.22 }} />
                  <div style={{ borderTop: `${w}px solid #000`, marginTop: blockPx * 0.14 }} />
                </div>
              );
            }
            return shell(
              <div style={{ height: blockPx * 0.75, display: 'flex', alignItems: 'center' }}>
                <div style={{ width: '100%', borderTop: `${w}px ${style2} #000` }} />
              </div>
            );
          }

          // ---- 留白 ----
          if (ln.gap !== undefined && ln.t === undefined && ln.l === undefined && ln.qr === undefined) {
            return shell(<div style={{ height: blockPx * spacing * ln.gap }} />);
          }

          // ---- 二维码 ----
          if (ln.qr) return shell(renderQr(ln.qr as number[][], ln.qrScale, key));

          // ---- 描边区块 ----
          if (ln.box) {
            const padX = px203(ln.boxPadX ?? 8);
            const padY = px203(ln.boxPadY ?? 5);
            const radius = ln.radius ? px203(ln.radius) : px203(2);
            const bw = Math.max(1, px203(ln.w ?? 1.4));
            const doubleBox = (ln as any).doubleBox === true;
            return shell(
              <div
                style={{
                  border: `${bw}px ${ln.dash ? 'dashed' : 'solid'} #000`,
                  borderRadius: radius,
                  padding: `${padY}px ${padX}px`,
                  display: ln.boxFit ? 'inline-block' : 'block',
                  width: ln.boxFit ? undefined : '100%',
                  textAlign: (ln.a as any) || 'center',
                  boxSizing: 'border-box',
                  boxShadow: doubleBox ? `inset 0 0 0 ${Math.max(1, bw * 0.7)}px #000` : undefined
                }}
              >
                {renderText(String(ln.t ?? ''), { align: ln.a, bold: ln.b, size: sizeMul, lh })}
              </div>
            );
          }

          // ---- 反白块 ----
          if (ln.invert) {
            return shell(
              <div style={{ margin: '0 auto', background: '#000', color: '#fff', padding: `${px203(4)}px ${px203(10)}px`, width: 'fit-content', textAlign: 'center', borderRadius: px203(2) }}>
                {renderText(String(ln.t ?? ''), { align: 'center', bold: ln.b, size: sizeMul, lh })}
              </div>
            );
          }

          // ---- 两栏行 ----
          if (ln.l !== undefined || ln.r !== undefined) {
            return shell(
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: px203(6),
                  fontSize: `${blockPt}pt`,
                  fontWeight: ln.b ? 800 : 400,
                  lineHeight: spacing * lh,
                  borderBottom: ln.dots ? `${Math.max(1, px203(1))}px dotted #999` : undefined
                }}
              >
                <span style={{ whiteSpace: 'pre-wrap' }}>{ln.l ?? ''}</span>
                <span style={{ whiteSpace: 'pre-wrap', textAlign: 'right' }}>{ln.r ?? ''}</span>
              </div>
            );
          }

          // ---- 单栏文本 ----
          return shell(
            <div style={{ fontSize: `${blockPt}pt`, fontWeight: ln.b ? 800 : 400, lineHeight: spacing * lh, textAlign: (ln.a as any) || 'left' }}>
              {renderText(String(ln.t ?? ''), { align: ln.a, bold: ln.b, size: sizeMul, lh })}
            </div>
          );
        })}
      </div>

      {/* 撕纸锯齿装饰下边缘 */}
      <div
        className="absolute left-0 right-0 -bottom-2 h-2"
        style={{
          background:
            'linear-gradient(45deg, transparent 33%, #fffffb 33%, #fffffb 66%, transparent 66%), linear-gradient(-45deg, transparent 33%, #fffffb 33%, #fffffb 66%, transparent 66%)',
          backgroundSize: '8px 8px'
        }}
      />
    </div>
  );
};
