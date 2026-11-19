import React from 'react';
import { ReceiptCopy, ReceiptNode, MechanicalSettings, NodeWrapStyle } from '../types/receipt';
import { printerAudio } from '../utils/audio';

interface ReceiptViewportProps {
  copies?: ReceiptCopy[];
  activeCopy: ReceiptCopy;
  activeContainerId?: string;
  onSelectContainer?: (containerId: string) => void;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onSelectCopy?: (copyId: string) => void;
  settings: MechanicalSettings;
  setSettings: React.Dispatch<React.SetStateAction<MechanicalSettings>>;
}

export const ReceiptViewport: React.FC<ReceiptViewportProps> = ({
  copies = [],
  activeCopy,
  activeContainerId,
  onSelectContainer,
  selectedNodeId,
  onSelectNode,
  onSelectCopy,
  settings,
  setSettings,
}) => {
  const is80mm = settings.rollWidth === '80';
  const paperWidthPx = is80mm ? 370 : 280;

  // Zoom handlers
  const handleZoomIn = () => {
    printerAudio.playBeep();
    setSettings((prev) => ({ ...prev, zoom: Math.min(150, prev.zoom + 10) }));
  };

  const handleZoomOut = () => {
    printerAudio.playBeep();
    setSettings((prev) => ({ ...prev, zoom: Math.max(70, prev.zoom - 10) }));
  };

  const handleZoomReset = () => {
    printerAudio.playBeep();
    setSettings((prev) => ({ ...prev, zoom: 100 }));
  };

  // Font family resolution
  const getFontFamily = () => {
    switch (settings.fontType) {
      case 'mono':
        return "'JetBrains Mono', 'Courier New', monospace";
      case 'serif':
        return "Georgia, 'Songti SC', 'STSong', serif";
      case 'hei':
      default:
        return "'JetBrains Mono', 'Inter', -apple-system, sans-serif";
    }
  };

  // Node helper
  const getNode = (idOrName: string): ReceiptNode | undefined => {
    const cleanId = idOrName.replace('node-', 'n-');
    const oldId = idOrName.replace('n-', 'node-');
    return (
      activeCopy.nodes.find((n) => n.id === idOrName) ||
      activeCopy.nodes.find((n) => n.id === cleanId) ||
      activeCopy.nodes.find((n) => n.id === oldId) ||
      activeCopy.nodes.find((n) => n.name === idOrName)
    );
  };

  // Dynamic wrapper style classes
  const getWrapClass = (wrapStyle: NodeWrapStyle, isInvert: boolean) => {
    if (wrapStyle === 'black_invert_banner' || isInvert) {
      return 'bg-[#111111] text-[#ffffff] p-2';
    }
    if (wrapStyle === 'vip_black_gold') {
      return 'bg-[#111111] text-[#ffffff] p-2 rounded shadow-sm';
    }
    if (wrapStyle === 'standard_border') {
      return 'border border-[#111111] p-2 bg-white text-[#111111]';
    }
    if (wrapStyle === 'stamp_voucher') {
      return 'border border-dashed border-[#111111] p-2 bg-white text-[#111111]';
    }
    return '';
  };

  return (
    <div
      id="receipt-bento"
      className="bento-card p-3.5 flex flex-col items-center bg-white h-full min-h-[820px] relative overflow-hidden border-slate-200/90"
    >
      {/* WYSIWYG Toolbar */}
      <div className="w-full bg-white/95 backdrop-blur border border-slate-200/90 rounded-xl px-3 py-1.5 mb-2 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-slate-700">receipt_long</span>
          <div className="flex flex-col">
            <span className="font-mono text-xs font-bold text-slate-800 tracking-wide flex items-center gap-1.5">
              <span>203 DPI ESC/POS RENDERER</span>
              {activeCopy.screenId && (
                <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-slate-500 font-mono font-normal">
                  ID: {activeCopy.screenId.slice(0, 8)}...
                </span>
              )}
            </span>
            <span className="font-mono text-[10px] text-slate-400 leading-none">
              点阵点径: 0.125mm · 打印面幅: {is80mm ? '80mm (576d)' : '58mm (384d)'} · {activeCopy.title}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 font-mono text-xs">
          {/* Raster overlay simulation toggle */}
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setSettings((prev) => ({ ...prev, rasterOverlay: !prev.rasterOverlay }));
            }}
            title="切换真实热敏点阵光栅拟真纹理"
            className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-0.5 rounded-lg border text-[11px] transition-colors flex items-center gap-1 cursor-pointer ${
              settings.rasterOverlay
                ? 'bg-slate-100 text-slate-800 border-slate-300 font-semibold shadow-2xs'
                : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200 font-medium'
            }`}
          >
            <span className="material-symbols-outlined text-[13px]">grid_4x4</span>
            <span>点阵光栅</span>
          </button>

          <button
            type="button"
            onClick={handleZoomReset}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-0.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium cursor-pointer"
          >
            {settings.zoom}%
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-0.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium cursor-pointer"
          >
            +
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-0.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium cursor-pointer"
          >
            -
          </button>
        </div>
      </div>

      {/* 经营联别快捷切换栏 (7 Copies Bar) */}
      {copies.length > 0 && onSelectCopy && (
        <div className="w-full bg-white border border-slate-200/90 rounded-xl px-2 py-1 mb-2 flex items-center justify-between gap-1 overflow-x-auto scrollbar-none shadow-2xs">
          <div className="flex items-center gap-1 shrink-0 pr-1 border-r border-slate-200">
            <span className="material-symbols-outlined text-[15px] text-amber-600">stacks</span>
            <span className="font-mono text-[10px] font-bold text-slate-700 uppercase">经营联别 (7联)</span>
          </div>
          <div className="flex items-center gap-1 flex-1 overflow-x-auto scrollbar-none">
            {copies.map((copy) => {
              const isActive = copy.id === activeCopy.id;
              return (
                <button
                  key={copy.id}
                  type="button"
                  onClick={() => {
                    printerAudio.playBeep();
                    onSelectCopy(copy.id);
                  }}
                  className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-0.5 rounded-lg font-mono text-[11px] whitespace-nowrap transition-all flex items-center gap-1 cursor-pointer border ${
                    isActive
                      ? 'bg-amber-500 text-white border-amber-600 font-semibold shadow-2xs'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 font-medium'
                  }`}
                  title={`${copy.title} · ${copy.subtitle}`}
                >
                  <span className="opacity-80">#{copy.number}</span>
                  <span className="text-[10px] font-sans">
                    {copy.title.replace(/^\d+\.\s*/, '').slice(0, 5)}
                  </span>
                  {isActive && <span className="w-1.5 h-1.5 rounded-full bg-white"></span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Physical Millimeter Ruler (0mm ~ 80mm or 58mm) */}
      <div
        className="flex flex-col mb-1 shrink-0 transition-all duration-200 select-none"
        style={{ width: `${paperWidthPx}px` }}
      >
        <div className="flex justify-between items-end font-mono text-[10px] text-gray-600 px-1 font-medium">
          <span>0mm</span>
          <span>10</span>
          <span>20</span>
          <span>30</span>
          <span>40</span>
          <span>50</span>
          {is80mm && <span>60</span>}
          {is80mm && <span>70</span>}
          <span>{is80mm ? '80mm' : '58mm'}</span>
        </div>

        {/* SVG Ruler ticks */}
        <div className="w-full h-3 bg-white border border-gray-300 rounded-t flex items-end px-1 overflow-hidden">
          <svg
            className="w-full h-2.5 text-gray-500"
            preserveAspectRatio="none"
            viewBox={is80mm ? '0 0 80 10' : '0 0 58 10'}
          >
            {is80mm ? (
              <path
                d="M0,10 L0,0 M10,10 L10,3 M20,10 L20,3 M30,10 L30,3 M40,10 L40,0 M50,10 L50,3 M60,10 L60,3 M70,10 L70,3 M80,10 L80,0"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.8"
              />
            ) : (
              <path
                d="M0,10 L0,0 M10,10 L10,3 M20,10 L20,3 M30,10 L30,3 M40,10 L40,0 M50,10 L50,3 M58,10 L58,0"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.8"
              />
            )}
          </svg>
        </div>

        {/* Dead zone & effective printable area */}
        <div className="w-full flex items-center justify-between text-[9px] font-mono px-1.5 py-0.5 bg-gray-100 border-x border-b border-gray-300 text-gray-600">
          <span className="text-red-600 font-semibold">{is80mm ? '4mm死区' : '3mm死区'}</span>
          <span className="text-black font-bold tracking-wider truncate px-1">
            ◄ 203 DPI 硬件打样 {is80mm ? '576 DOTS (72mm)' : '384 DOTS (48mm)'} ►
          </span>
          <span className="text-red-600 font-semibold">{is80mm ? '4mm死区' : '3mm死区'}</span>
        </div>
      </div>

      {/* Simulated Thermal Receipt Paper */}
      <div
        className="w-full flex-1 flex flex-col items-center overflow-y-auto pb-4"
        style={{ transform: `scale(${settings.zoom / 100})`, transformOrigin: 'top center' }}
      >
        <div
          id="receipt-paper"
          style={{
            width: `${paperWidthPx}px`,
            fontFamily: getFontFamily(),
            fontSize: `${settings.fontSizePt}pt`,
            paddingLeft: `${Math.max(12, settings.marginMm * 4.5)}px`,
            paddingRight: `${Math.max(12, settings.marginMm * 4.5)}px`,
          }}
          className={`bg-[#ffffff] text-[#111111] shadow-2xl relative font-mono selection:bg-black selection:text-white shrink-0 my-1 transition-all duration-200 border border-gray-300 ${
            settings.rasterOverlay ? 'thermal-dotmatrix-effect' : ''
          }`}
        >
          {/* Top Jagged Serrated Tear Edge */}
          <div className="w-full h-3 bg-white -mt-2 overflow-hidden flex border-t border-gray-200 tear-sawtooth-top"></div>

          {/* Paper Content Body */}
          {(() => {
            const isSuite1 = (activeCopy.suiteId === 'suite-1' || activeCopy.id === 'copy-1' || activeCopy.id === 's1-c1') && activeCopy.number === 1;
            const isSuite2 = (activeCopy.suiteId === 'suite-2' || activeCopy.id === 'copy-2' || activeCopy.id === 's2-c1') && activeCopy.number === 1;
            const isSuite3 = (activeCopy.suiteId === 'suite-3' || activeCopy.id === 'copy-3' || activeCopy.id === 's3-c1') && activeCopy.number === 1;
            const isSuite4 = (activeCopy.suiteId === 'suite-4' || activeCopy.id === 'copy-4' || activeCopy.id === 's4-c1') && activeCopy.number === 1;
            const isSuite5 = (activeCopy.suiteId === 'suite-5' || activeCopy.id === 'copy-5' || activeCopy.id === 's5-c1') && activeCopy.number === 1;
            const isSuite6 = (activeCopy.suiteId === 'suite-6' || activeCopy.id === 'copy-6' || activeCopy.id === 's6-c1') && activeCopy.number === 1;
            const isSuite7 = (activeCopy.suiteId === 'suite-7' || activeCopy.id === 'copy-7' || activeCopy.id === 's7-c1') && activeCopy.number === 1;
            return (
          <div
            className="py-4 flex flex-col"
            style={{ gap: `${settings.lineSpacingPx + 6}px` }}
          >
            {/* Top Feed White Space */}
            <div style={{ height: `${settings.topFeedRows * 8}px` }}></div>

            {/* ========================================================
                SCREEN 1: 黑金尊享·会员私享 (2ae3168338644c959e7990ade8579e31)
               ======================================================== */}
            {isSuite1 && (
              <>
                {/* 抬头 Banner */}
                {(() => {
                  const node = getNode('node-101') || activeCopy.nodes[0];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col items-center text-center cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div
                        className={`${getWrapClass(
                          node?.wrapStyle || 'vip_black_gold',
                          node?.invertPrint ?? true
                        )} font-bold text-xs tracking-widest uppercase mb-1 w-full text-center`}
                      >
                        {node?.text || '✦ NOIR & OR · 黑金私享会所 ✦'}
                      </div>
                      <div className="text-[11px] tracking-wide font-bold">
                        {node?.meta?.subtext || 'PRIVATE BLACK GOLD SALON · MEMBER PRIVILEGE'}
                      </div>
                      <div className="text-[9px] text-gray-600 font-mono">
                        {node?.meta?.note || '机具: POS-VIP-01 · 侍者: Concierge Hugo'}
                      </div>
                    </div>
                  );
                })()}

                <div className="border-b-2 border-dashed border-[#111111] my-0.5"></div>

                {/* VIP 钻卡徽章 */}
                {(() => {
                  const node = getNode('node-102') || activeCopy.nodes[1];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      } ${getWrapClass(node?.wrapStyle || 'vip_black_gold', node?.invertPrint ?? true)}`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span>{node?.text || '♛ VIP MEMBER: BG-889901'}</span>
                        <span className="text-[9px] px-1 bg-amber-400 text-black font-extrabold rounded">
                          黑钻终身
                        </span>
                      </div>
                      <div className="text-[9.5px] mt-1 opacity-90 font-mono">
                        {node?.meta?.subtext || '尊享专属包厢免低消 · 3.5倍积分返利 · 侍酒师专侍'}
                      </div>
                      <div className="text-[8.5px] mt-0.5 text-gray-300 font-mono">
                        {node?.meta?.note || '入会日期: 2021.06 · 累计贡献值: 184,200'}
                      </div>
                    </div>
                  );
                })()}

                {/* 菜单明细品项表格 */}
                {(() => {
                  const node = getNode('node-103') || activeCopy.nodes[2];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col text-xs mt-1 cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="flex justify-between font-bold border-b border-[#111111] pb-1 text-[11px]">
                        <span className="w-1/2">尊享私厨菜品</span>
                        <span className="w-1/6 text-center">数量</span>
                        <span className="w-1/3 text-right">金额(元)</span>
                      </div>

                      <div className="flex flex-col divide-y divide-dotted divide-gray-400 py-1 font-mono text-[11px]">
                        <div className="flex justify-between py-1 items-center">
                          <div className="w-1/2 flex flex-col">
                            <span className="font-bold">蓝鳍金枪鱼大腹鱼子酱</span>
                            <span className="text-[9px] text-gray-500">奥西特拉鲟鱼子酱 / 50g</span>
                          </div>
                          <span className="w-1/6 text-center font-bold">× 1</span>
                          <span className="w-1/3 text-right font-bold">880.00</span>
                        </div>
                        <div className="flex justify-between py-1 items-center">
                          <div className="w-1/2 flex flex-col">
                            <span className="font-bold">日本A5宫崎牛西冷牛排</span>
                            <span className="text-[9px] text-gray-500">炭烤三分熟 / 200g</span>
                          </div>
                          <span className="w-1/6 text-center font-bold">× 1</span>
                          <span className="w-1/3 text-right font-bold">1,080.00</span>
                        </div>
                        <div className="flex justify-between py-1 items-center">
                          <div className="w-1/2 flex flex-col">
                            <span className="font-bold">阿尔巴白松露手擀宽面</span>
                            <span className="text-[9px] text-gray-500">手工揉制 / 白松露现刨</span>
                          </div>
                          <span className="w-1/6 text-center font-bold">× 1</span>
                          <span className="w-1/3 text-right font-bold">480.00</span>
                        </div>
                        <div className="flex justify-between py-1 items-center">
                          <div className="w-1/2 flex flex-col">
                            <span className="font-bold">佩里戈尔黑松露舒芙蕾</span>
                            <span className="text-[9px] text-gray-500">配陈年干邑冰淇淋</span>
                          </div>
                          <span className="w-1/6 text-center font-bold">× 1</span>
                          <span className="w-1/3 text-right font-bold">240.00</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* 结算区块 */}
                {(() => {
                  const node = getNode('node-104') || activeCopy.nodes[3];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`border-t-2 border-[#111111] pt-1.5 flex flex-col gap-0.5 text-xs font-mono cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="flex justify-between">
                        <span>私享盛筵品鉴总计:</span>
                        <span>¥2,680.00</span>
                      </div>
                      <div className="flex justify-between text-gray-700">
                        <span>黑钻会员免服务费 (15%):</span>
                        <span>- ¥402.00 (已免)</span>
                      </div>
                      <div className="flex justify-between font-bold text-sm border-t border-dashed border-[#111111] pt-1 mt-0.5">
                        <span>实付扣缴 (PAID):</span>
                        <span className="text-base tracking-tight">¥ 2,680.00</span>
                      </div>
                      <div className="text-[9px] text-gray-500 flex justify-between">
                        <span>扣款凭据: 会员卡储值账户扣除</span>
                        <span>交易号: #TR-99821</span>
                      </div>
                    </div>
                  );
                })()}

                {/* 会员积分对账凭证 */}
                {(() => {
                  const node = getNode('node-105') || activeCopy.nodes[4];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`mt-1 cursor-pointer p-2 border border-[#111111] rounded bg-white text-center font-mono transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="text-[11px] font-bold">
                        {node?.text || '本次积分 +3,700 PTS | 账户当前结余: 32,100 PTS'}
                      </div>
                      <div className="text-[9px] text-gray-600 mt-0.5">
                        {node?.meta?.note || '储值账户余额: ¥ 18,320.00 · 积分可全额抵现'}
                      </div>
                    </div>
                  );
                })()}

                {/* 专属礼遇撕纸副券 */}
                {(() => {
                  const node = getNode('node-106') || activeCopy.nodes[5];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`mt-1 cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      } ${getWrapClass(node?.wrapStyle || 'stamp_voucher', node?.invertPrint ?? false)}`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span>{node?.text || '✂ 专属礼遇: 获赠法国勃艮第特级园试饮一瓶'}</span>
                        <span className="font-mono text-[9px] px-1 bg-black text-white">
                          {node?.meta?.price || 'VALUE ¥880'}
                        </span>
                      </div>
                      <div className="text-[9px] text-gray-600 mt-0.5">
                        {node?.meta?.note || '* 30日内于全国私享会所包厢有效 · 凭此票副券核销'}
                      </div>
                    </div>
                  );
                })()}

                {/* 二维码认证 */}
                {(() => {
                  const node = getNode('node-107') || activeCopy.nodes[6];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`mt-2 flex flex-col items-center text-center cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="w-20 h-20 bg-white border border-[#111111] p-1 flex items-center justify-center">
                        <span className="material-symbols-outlined text-[36px] text-black">qr_code_2</span>
                      </div>
                      <span className="text-[10px] font-bold mt-1 font-mono">
                        {node?.meta?.subtext || '出示此二维码至专属管家处尊享快速免密结账'}
                      </span>
                      <span className="text-[9px] text-gray-500 font-mono">
                        TOKEN: BG-889901-2026-OCT
                      </span>
                    </div>
                  );
                })()}
              </>
            )}

            {/* ========================================================
                SCREEN 2: 右岸法式·账单画廊 (d735504994ed48afa56446eb9588ac6a)
               ======================================================== */}
            {isSuite2 && (
              <>
                {/* French Header */}
                {(() => {
                  const node = getNode('node-201') || activeCopy.nodes[0];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col items-center text-center cursor-pointer transition-all font-serif ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="text-base font-bold tracking-widest uppercase mb-0.5">
                        {node?.text || '~ BISTROT DE LA RIVE DROITE ~'}
                      </div>
                      <div className="text-[11px] italic text-gray-800">
                        {node?.meta?.subtext || 'CUISINE TRADITIONNELLE FRANÇAISE · 右岸法餐'}
                      </div>
                      <div className="text-[9px] text-gray-600 font-mono mt-0.5">
                        {node?.meta?.note || '18 Rue de Richelieu, 75001 Paris / 上海安福路店'}
                      </div>
                    </div>
                  );
                })()}

                <div className="border-b border-[#111111] my-1"></div>

                {/* Table metadata */}
                {(() => {
                  const node = getNode('node-202') || activeCopy.nodes[1];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`p-1.5 border border-[#111111] text-center font-mono cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="text-[11px] font-bold">
                        {node?.text || 'Table 14 · 2 Couverts · Service du Soir'}
                      </div>
                      <div className="text-[9px] text-gray-600 mt-0.5">
                        {node?.meta?.note || 'Addition N° 2026-0814 · Serveur: Matthieu · 20:15'}
                      </div>
                    </div>
                  );
                })()}

                {/* Dot-leader menu items */}
                {(() => {
                  const node = getNode('node-203') || activeCopy.nodes[2];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col text-xs font-serif cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="border-b border-gray-400 pb-1 text-[11px] font-bold italic text-center">
                        ~ Plats & Desserts de Tradition ~
                      </div>
                      <div className="flex flex-col divide-y divide-dotted divide-gray-300 py-1 font-mono text-[10.5px]">
                        <div className="flex justify-between py-1">
                          <span>Tartare de Boeuf au Couteau . . . .</span>
                          <span className="font-bold">€ 28.00</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span>Soupe à l'Oignon Gratinée . . . . .</span>
                          <span className="font-bold">€ 18.00</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span>Magret de Canard Rôti au Miel . . .</span>
                          <span className="font-bold">€ 42.00</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span>Sole Meunière de Petit Bateau . . .</span>
                          <span className="font-bold">€ 58.00</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span>Soufflé Chaud au Grand Marnier . . .</span>
                          <span className="font-bold">€ 24.00</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span>Badoit Eau Gazeuse (75cl) . . . . .</span>
                          <span className="font-bold">€ 16.00</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Total and tax */}
                {(() => {
                  const node = getNode('node-204') || activeCopy.nodes[3];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`border-t-2 border-[#111111] pt-1.5 flex flex-col gap-0.5 text-xs font-mono cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="flex justify-between">
                        <span>Total Hors Taxes (HT):</span>
                        <span>€ 155.00</span>
                      </div>
                      <div className="flex justify-between text-gray-700">
                        <span>TVA 20% (Taxe):</span>
                        <span>€ 31.00</span>
                      </div>
                      <div className="flex justify-between font-bold text-sm border-t border-dashed border-[#111111] pt-1 mt-0.5">
                        <span>TOTAL TTC / NET:</span>
                        <span className="text-base tracking-tight font-serif">€ 186.00</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Service note */}
                {(() => {
                  const node = getNode('node-205') || activeCopy.nodes[4];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`text-center font-mono text-[9.5px] text-gray-600 cursor-pointer p-1 transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div>{node?.text || 'Service & Taxe Inclus · 10% 服务费已含于总价中'}</div>
                      <div className="text-[8.5px] mt-0.5 text-gray-500">
                        {node?.meta?.subtext || 'TVA 20% (€31.00) · Mode de Paiement: Carte Bancaire'}
                      </div>
                    </div>
                  );
                })()}

                {/* Gratitude & Footer */}
                {(() => {
                  const node = getNode('node-206') || activeCopy.nodes[5];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`text-center font-serif text-xs mt-1 border-t border-gray-400 pt-2 cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="italic font-bold">
                        {node?.text || 'Merci de votre visite · Au plaisir de vous revoir'}
                      </div>
                      <div className="text-[9px] text-gray-500 font-mono mt-1">
                        {node?.meta?.note || 'Wifi: RiveDroite_Guest · Pwd: bonappetit2026'}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}

            {/* ========================================================
                SCREEN 3: 黑曜精酿·居中殿堂 (8310493832930012486)
               ======================================================== */}
            {isSuite3 && (
              <>
                {/* 门店抬头 Logo / Banner */}
                {(() => {
                  const node = getNode('node-301') || activeCopy.nodes[0];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col items-center text-center cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div
                        className={`${getWrapClass(
                          node?.wrapStyle || 'black_invert_banner',
                          node?.invertPrint ?? true
                        )} font-bold text-xs tracking-widest uppercase mb-1 w-full text-center`}
                      >
                        {node?.text || '✦ BLACK CRAFT BEER & BISTRO ✦'}
                      </div>
                      <div className="text-[11px] tracking-wide font-bold">
                        {node?.meta?.subtext || '黑曜精酿餐酒馆 (太古里旗舰店)'}
                      </div>
                      <div className="text-[9px] text-gray-600 font-mono">
                        {node?.meta?.note || '机具: POS-02 · 操作员: 088 · 联别: [01-堂食桌台]'}
                      </div>
                    </div>
                  );
                })()}

                <div className="border-b-2 border-dashed border-[#111111] my-1"></div>

                {/* 桌号与单号强调区 (大型点阵字符仿真) */}
                {(() => {
                  const node = getNode('node-302') || activeCopy.nodes[1];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col items-center py-2 px-1 cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      } ${node?.invertPrint ? 'bg-[#111111] text-white' : 'border border-[#111111]'}`}
                    >
                      <div className="font-mono text-sm tracking-wider font-bold">
                        {node?.text || '桌台 [ A - 0 8 ]'}
                      </div>
                      <div className="font-mono text-[10px] mt-0.5 opacity-90">
                        {node?.meta?.note || '就餐: 4位客人  单号: #20241018-094  时间: 19:42'}
                      </div>
                    </div>
                  );
                })()}

                {/* 菜单明细品项表格 */}
                {(() => {
                  const node = getNode('node-303') || activeCopy.nodes[2];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col text-xs mt-1 cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="flex justify-between font-bold border-b border-[#111111] pb-1 text-[11px]">
                        <span className="w-1/2">品名规格</span>
                        <span className="w-1/6 text-center">数量</span>
                        <span className="w-1/3 text-right">金额(元)</span>
                      </div>

                      <div className="flex flex-col divide-y divide-dotted divide-gray-400 py-1 font-mono text-[11px]">
                        <div className="flex justify-between py-1 items-center">
                          <div className="w-1/2 flex flex-col">
                            <span className="font-bold">西海岸双倍IPA</span>
                            <span className="text-[9px] text-gray-500">500ml / 精酿鲜啤</span>
                          </div>
                          <span className="w-1/6 text-center font-bold">× 2</span>
                          <span className="w-1/3 text-right font-bold">96.00</span>
                        </div>
                        <div className="flex justify-between py-1 items-center">
                          <div className="w-1/2 flex flex-col">
                            <span className="font-bold">低温慢烤安格斯牛排</span>
                            <span className="text-[9px] text-gray-500">M5 / 五分熟 / 迷迭香</span>
                          </div>
                          <span className="w-1/6 text-center font-bold">× 1</span>
                          <span className="w-1/3 text-right font-bold">188.00</span>
                        </div>
                        <div className="flex justify-between py-1 items-center">
                          <div className="w-1/2 flex flex-col">
                            <span className="font-bold">松露帕玛森薯条</span>
                            <span className="text-[9px] text-gray-500">配蒜香蛋黄酱</span>
                          </div>
                          <span className="w-1/6 text-center font-bold">× 1</span>
                          <span className="w-1/3 text-right font-bold">48.00</span>
                        </div>
                        <div className="flex justify-between py-1 items-center">
                          <div className="w-1/2 flex flex-col">
                            <span className="font-bold">波士顿龙虾烩意面</span>
                            <span className="text-[9px] text-gray-500">微辣 / 手工宽面</span>
                          </div>
                          <span className="w-1/6 text-center font-bold">× 1</span>
                          <span className="w-1/3 text-right font-bold">128.00</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* 汇总计算区块 */}
                {(() => {
                  const node = getNode('node-304') || activeCopy.nodes[3];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`border-t-2 border-[#111111] pt-1.5 flex flex-col gap-0.5 text-xs font-mono cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="flex justify-between">
                        <span>菜品原价小计:</span>
                        <span>¥460.00</span>
                      </div>
                      <div className="flex justify-between text-gray-700">
                        <span>黑卡会员专享 8.5折:</span>
                        <span>- ¥69.00</span>
                      </div>
                      <div className="flex justify-between text-gray-700">
                        <span>夜间畅饮券抵扣:</span>
                        <span>- ¥20.20</span>
                      </div>
                      <div className="flex justify-between font-bold text-sm border-t border-dashed border-[#111111] pt-1 mt-0.5">
                        <span>实付应收 (NET):</span>
                        <span className="text-base tracking-tight">¥370.80</span>
                      </div>
                      <div className="text-[9px] text-gray-500 flex justify-between">
                        <span>支付方式: 微信扫码即时付</span>
                        <span>已结清 (PAID)</span>
                      </div>
                    </div>
                  );
                })()}

                {/* VIP 黑金专属权益卡块 */}
                {(() => {
                  const node = getNode('node-305') || activeCopy.nodes[4];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`mt-1 cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      } ${getWrapClass(node?.wrapStyle || 'vip_black_gold', node?.invertPrint ?? true)}`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span>♛ VIP BLACK DIAMOND</span>
                        <span>本次累计 370 积分</span>
                      </div>
                      <div className="text-[9px] mt-0.5 opacity-90 font-mono">
                        {node?.text || '尊享优先候餐 · 赠下期 50 元精酿体验券'}
                      </div>
                    </div>
                  );
                })()}

                {/* 优惠副券 / 撕纸联 (邮票打孔线) */}
                {(() => {
                  const node = getNode('node-306') || activeCopy.nodes[5];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`mt-1 cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      } ${getWrapClass(node?.wrapStyle || 'stamp_voucher', node?.invertPrint ?? false)}`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span>✂ 凭券享晚市生啤买一赠一</span>
                        <span className="font-mono text-[9px]">NO.9928</span>
                      </div>
                      <div className="text-[9px] text-gray-600 mt-0.5">
                        {node?.text || '有效期至 2024.11.30 · 撕下即生效'}
                      </div>
                    </div>
                  );
                })()}

                {/* 二维码与条形码 */}
                {(() => {
                  const node = getNode('node-307') || activeCopy.nodes[6];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`mt-2 flex flex-col items-center text-center cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="w-20 h-20 bg-white border border-[#111111] p-1 flex items-center justify-center">
                        <span className="material-symbols-outlined text-[36px] text-black">qr_code_2</span>
                      </div>
                      <span className="text-[10px] font-bold mt-1 font-mono">
                        {node?.meta?.subtext || '扫码开具增值税电子发票 · 自助对账'}
                      </span>
                      <div className="mt-1 flex justify-center items-end gap-0.5 h-5">
                        <span className="w-0.5 h-full bg-black"></span>
                        <span className="w-1 h-full bg-black"></span>
                        <span className="w-0.5 h-3/4 bg-black"></span>
                        <span className="w-1.5 h-full bg-black"></span>
                        <span className="w-0.5 h-full bg-black"></span>
                        <span className="w-2 h-full bg-black"></span>
                        <span className="w-0.5 h-full bg-black"></span>
                        <span className="w-1.5 h-3/4 bg-black"></span>
                        <span className="w-0.5 h-full bg-black"></span>
                        <span className="w-1 h-full bg-black"></span>
                      </div>
                    </div>
                  );
                })()}
              </>
            )}

            {/* ========================================================
                SCREEN 4: 右岸法式·精选酒单 (13642290809645550419)
               ======================================================== */}
            {isSuite4 && (
              <>
                {/* Cellar Header */}
                {(() => {
                  const node = getNode('node-401') || activeCopy.nodes[0];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`p-2 border border-[#111111] text-center font-serif cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="text-sm font-bold tracking-widest uppercase">
                        {node?.text || '~ LA CAVE DU BISTROT ~'}
                      </div>
                      <div className="text-[10px] italic text-gray-700 mt-0.5">
                        {node?.meta?.subtext || 'SÉLECTION DU SOMMELIER · 右岸酒窖精选'}
                      </div>
                      <div className="text-[8.5px] text-gray-500 font-mono mt-0.5">
                        {node?.meta?.note || '侍酒总监: Antoine Dupont · 窖藏温控: 12.5°C'}
                      </div>
                    </div>
                  );
                })()}

                {/* Sommelier tasting note */}
                {(() => {
                  const node = getNode('node-402') || activeCopy.nodes[1];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`text-center font-mono text-[10.5px] cursor-pointer p-1 transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="font-bold">{node?.text || 'Table 14 · Sommelier Pairing / 侍酒品鉴专单'}</div>
                      <div className="text-[9px] text-gray-600 italic">
                        {node?.meta?.note || '醒酒说明: 勃艮第干红提前35分钟开瓶透气'}
                      </div>
                    </div>
                  );
                })()}

                {/* Wine item list */}
                {(() => {
                  const node = getNode('node-403') || activeCopy.nodes[2];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col text-xs font-serif cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="border-b border-[#111111] pb-1 text-[11px] font-bold text-center">
                        ~ Vins & Champagnes de Terroir ~
                      </div>
                      <div className="flex flex-col divide-y divide-dotted divide-gray-300 py-1 font-mono text-[10px]">
                        <div className="py-1">
                          <div className="flex justify-between font-bold">
                            <span>2020 Chablis Grand Cru "Les Clos"</span>
                            <span>€ 38.00</span>
                          </div>
                          <div className="text-[8.5px] text-gray-500">Domaine Christian Moreau · Verre 120ml</div>
                        </div>
                        <div className="py-1">
                          <div className="flex justify-between font-bold">
                            <span>2018 Domaine Dujac Morey-St-Denis</span>
                            <span>€ 55.00</span>
                          </div>
                          <div className="text-[8.5px] text-gray-500">Premier Cru Aux Combottes · Verre 120ml</div>
                        </div>
                        <div className="py-1">
                          <div className="flex justify-between font-bold">
                            <span>2015 Château Margaux Premier Cru</span>
                            <span>€ 235.00</span>
                          </div>
                          <div className="text-[8.5px] text-gray-500">Grand Cru Classé 1855 · Bouteille 750ml</div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Total wine summary */}
                {(() => {
                  const node = getNode('node-404') || activeCopy.nodes[3];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`border-t-2 border-[#111111] pt-1.5 flex justify-between font-mono font-bold text-xs cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <span>{node?.text || 'TOTAL VINS: € 328.00'}</span>
                      <span className="text-[10px] text-gray-600 font-normal">已含水晶酒具养护费</span>
                    </div>
                  );
                })()}

                {/* Sommelier advice & sign */}
                {(() => {
                  const node = getNode('node-405') || activeCopy.nodes[4];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`p-2 border border-dashed border-[#111111] text-center font-mono text-[9.5px] cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="font-bold">{node?.text || '✦ 适饮提示: 夏布利特级园建议品饮温度 10~12°C ✦'}</div>
                      <div className="text-[8.5px] text-gray-500 mt-0.5">
                        {node?.meta?.subtext || 'Zalto 手工水晶酒具已消毒备置'}
                      </div>
                    </div>
                  );
                })()}

                {(() => {
                  const node = getNode('node-406') || activeCopy.nodes[5];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`text-center font-mono text-[10px] text-gray-700 mt-1 cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div>{node?.text || 'Sommelier: A.Dupont ____________ (签名核验)'}</div>
                    </div>
                  );
                })()}
              </>
            )}

            {/* ========================================================
                SCREEN 5: 左岸咖啡馆·报章诗意 (355377e4ca9b4631bbaf2100334f9324)
               ======================================================== */}
            {isSuite5 && (
              <>
                {/* Newspaper Masthead */}
                {(() => {
                  const node = getNode('node-501') || activeCopy.nodes[0];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`border border-double border-[#111111] p-1.5 text-center font-mono cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="text-[12px] font-black tracking-tighter uppercase">
                        {node?.text || '═══ LE JOURNAL DU CAFÉ DE FLORE ═══'}
                      </div>
                      <div className="text-[8.5px] tracking-wide text-gray-700 border-t border-b border-gray-300 py-0.5 my-0.5">
                        {node?.meta?.subtext || 'ÉDITION MATINALE · VOL. 84 N° 1928 · SAINT-GERMAIN'}
                      </div>
                      <div className="text-[8px] text-gray-500 italic">
                        {node?.meta?.note || '“在巴黎，咖啡馆是写作者的起居室与思想工坊”'}
                      </div>
                    </div>
                  );
                })()}

                {/* Literary Quote */}
                {(() => {
                  const node = getNode('node-502') || activeCopy.nodes[1];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`text-center font-serif py-1 px-2 border-l-2 border-r-2 border-gray-400 bg-gray-50/50 cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="text-[11px] font-bold italic text-gray-800">
                        {node?.text || '“时间是一座咖啡馆，我们在此相遇、停留并遗忘。”'}
                      </div>
                      <div className="text-[8.5px] text-gray-500 font-mono mt-0.5">
                        {node?.meta?.subtext || '— 萨特与波伏娃常驻桌位 No.208 留念'}
                      </div>
                    </div>
                  );
                })()}

                {/* Cafe order matrix */}
                {(() => {
                  const node = getNode('node-503') || activeCopy.nodes[2];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col text-xs font-mono cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="border-b border-[#111111] pb-0.5 text-[10px] font-bold uppercase flex justify-between">
                        <span>PÂTISSERIE & BOISSONS</span>
                        <span>TARIF</span>
                      </div>
                      <div className="flex flex-col divide-y divide-gray-200 py-1 text-[10.5px]">
                        <div className="flex justify-between py-0.5">
                          <span>Café Espresso Pur Arabica × 2</span>
                          <span className="font-bold">€ 12.00</span>
                        </div>
                        <div className="flex justify-between py-0.5">
                          <span>Croissant au Beurre d'Isigny × 2</span>
                          <span className="font-bold">€ 10.00</span>
                        </div>
                        <div className="flex justify-between py-0.5">
                          <span>Infusion Verveine Menthe × 1</span>
                          <span className="font-bold">€ 10.50</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Total */}
                {(() => {
                  const node = getNode('node-504') || activeCopy.nodes[3];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`border-t-2 border-[#111111] pt-1 flex justify-between font-mono font-bold text-xs cursor-pointer p-1 transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <span>{node?.text || '净额小计: € 32.50 (已结讫)'}</span>
                      <span className="text-[10px] text-gray-500 font-normal">ESPÈCES (CASH)</span>
                    </div>
                  );
                })()}

                {/* Salon Announcement */}
                {(() => {
                  const node = getNode('node-505') || activeCopy.nodes[4];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`mt-1 p-1.5 border border-dashed border-[#111111] text-center font-mono text-[9px] cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="font-bold text-slate-900">
                        {node?.text || '【本周左岸哲学沙龙】 周五晚 19:30 二楼露台举行'}
                      </div>
                      <div className="text-gray-500 mt-0.5">
                        {node?.meta?.subtext || '凭此小票享有当日旧书摊购书85折礼遇'}
                      </div>
                    </div>
                  );
                })()}

                {/* Barcode */}
                {(() => {
                  const node = getNode('node-506') || activeCopy.nodes[5];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`mt-1 flex flex-col items-center cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="flex justify-center items-end gap-0.5 h-6">
                        <span className="w-1 h-full bg-black"></span>
                        <span className="w-0.5 h-3/4 bg-black"></span>
                        <span className="w-1.5 h-full bg-black"></span>
                        <span className="w-0.5 h-full bg-black"></span>
                        <span className="w-2 h-full bg-black"></span>
                        <span className="w-0.5 h-full bg-black"></span>
                        <span className="w-1.5 h-3/4 bg-black"></span>
                        <span className="w-0.5 h-full bg-black"></span>
                        <span className="w-1 h-full bg-black"></span>
                        <span className="w-2 h-full bg-black"></span>
                      </div>
                      <span className="font-mono text-[8px] tracking-widest mt-0.5">
                        {node?.text || 'FLORE-1928-PARIS-2026'}
                      </span>
                    </div>
                  );
                })()}
              </>
            )}

            {/* ========================================================
                SCREEN 6: 米其林品鉴·侍酒私享 (31b60523e9334f44802fb81f12e99064)
               ======================================================== */}
            {isSuite6 && (
              <>
                {/* Michelin 3 Stars Header */}
                {(() => {
                  const node = getNode('node-601') || activeCopy.nodes[0];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col items-center text-center cursor-pointer font-serif transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="text-sm font-bold tracking-widest text-[#111111]">
                        {node?.text || '✦ ✦ ✦ RESTAURANT L\'ÉTOILE ✦ ✦ ✦'}
                      </div>
                      <div className="text-[10.5px] italic text-gray-800 mt-0.5">
                        {node?.meta?.subtext || 'MICHELIN GUIDE 3 STARS · 三星盛筵'}
                      </div>
                      <div className="text-[8.5px] text-gray-500 font-mono">
                        {node?.meta?.note || 'Chef Propriétaire: Pierre Maréchal · Table d\'Honneur'}
                      </div>
                    </div>
                  );
                })()}

                <div className="border-b-2 border-[#111111] my-0.5"></div>

                {/* Guest info */}
                {(() => {
                  const node = getNode('node-602') || activeCopy.nodes[1];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`p-1.5 border border-[#111111] text-center font-mono cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="text-[11px] font-bold">
                        {node?.text || 'VIP GUEST: M. Alexandre & Invité (2 Couverts)'}
                      </div>
                      <div className="text-[9.5px] text-gray-700 mt-0.5">
                        {node?.meta?.subtext || 'MENU DÉGUSTATION EN 7 ÉTAPES · 7道经典赏味'}
                      </div>
                      <div className="text-[8.5px] text-gray-500">
                        {node?.meta?.note || 'Accord Mets & Vins (侍酒师逐道定制配酒已确认)'}
                      </div>
                    </div>
                  );
                })()}

                {/* 7 Courses Tasting Menu */}
                {(() => {
                  const node = getNode('node-603') || activeCopy.nodes[2];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col text-xs font-serif cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="border-b border-[#111111] pb-1 text-[11px] font-bold text-center italic">
                        ~ Menu Dégustation en 7 Étapes ~
                      </div>
                      <div className="flex flex-col divide-y divide-dotted divide-gray-300 py-1 font-mono text-[9.5px]">
                        <div className="py-1">
                          <div className="font-bold">I. Amuse: 鱼子酱金箔千层 Tartlette</div>
                          <div className="text-[8px] text-gray-500">Pairing: 2012 Dom Pérignon Vintage</div>
                        </div>
                        <div className="py-1">
                          <div className="font-bold">II. Entrée: 法国黑松露煨野生扇贝</div>
                          <div className="text-[8px] text-gray-500">Pairing: 2019 Meursault Premier Cru</div>
                        </div>
                        <div className="py-1">
                          <div className="font-bold">III. Poisson: 布列塔尼蓝龙虾配白黄油汁</div>
                          <div className="text-[8px] text-gray-500">Pairing: 2018 Puligny-Montrachet</div>
                        </div>
                        <div className="py-1">
                          <div className="font-bold">IV. Viande: 熟成夏洛莱牛里脊配羊肚菌</div>
                          <div className="text-[8px] text-gray-500">Pairing: 2016 Côte-Rôtie Brune & Blonde</div>
                        </div>
                        <div className="py-1">
                          <div className="font-bold">V. Pré-Dessert: 柑橘冰霜配香槟啫喱</div>
                          <div className="text-[8px] text-gray-500">Nettoyage du Palais</div>
                        </div>
                        <div className="py-1">
                          <div className="font-bold">VI. Dessert: 委内瑞拉黑巧轻盈舒芙蕾</div>
                          <div className="text-[8px] text-gray-500">Pairing: 2010 Château d'Yquem Sauternes</div>
                        </div>
                        <div className="py-1">
                          <div className="font-bold">VII. Mignardises: 手工松露生巧与开心果玛德琳</div>
                          <div className="text-[8px] text-gray-500">Café de Spécialité</div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Grand total */}
                {(() => {
                  const node = getNode('node-604') || activeCopy.nodes[3];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`border-t-2 border-[#111111] pt-1.5 flex justify-between font-mono font-bold text-xs cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <span>{node?.text || 'ADDITION FINALE: € 780.00'}</span>
                      <span className="text-[10px] text-gray-500 font-normal">2 MENUS + 2 ACCORDS</span>
                    </div>
                  );
                })()}

                {/* Chef signature quote */}
                {(() => {
                  const node = getNode('node-605') || activeCopy.nodes[4];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`text-center font-serif text-[10px] italic text-gray-800 p-1 cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div>{node?.text || '“烹饪是一门短暂而永恒的艺术，感恩今晚与您共享灵感。”'}</div>
                      <div className="text-[8px] text-gray-500 font-mono mt-0.5">
                        {node?.meta?.subtext || '主厨 Pierre Maréchal 亲笔致意'}
                      </div>
                    </div>
                  );
                })()}

                {/* Relais seal */}
                {(() => {
                  const node = getNode('node-606') || activeCopy.nodes[5];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`mt-1 p-1.5 border border-dashed border-[#111111] text-center font-mono text-[9px] cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="font-bold">{node?.text || '⚜ SCELLÉ OFFICIEL · RELAIS & CHÂTEAUX ⚜'}</div>
                      <div className="text-[8px] text-gray-500 mt-0.5">
                        {node?.meta?.note || '认证编号: RC-2026-PARIS-0089'}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}

            {/* ========================================================
                SCREEN 7: 古典藏书票·铜版蚀刻 (5acd8d08a12a468a997bcdfdf6b01d96)
               ======================================================== */}
            {isSuite7 && (
              <>
                {/* Ex Libris Emblem */}
                {(() => {
                  const node = getNode('node-701') || activeCopy.nodes[0];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col items-center text-center cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div
                        className={`${getWrapClass(
                          node?.wrapStyle || 'black_invert_banner',
                          node?.invertPrint ?? true
                        )} font-bold text-xs tracking-widest uppercase mb-1 w-full text-center`}
                      >
                        {node?.text || '❖ EX LIBRIS · 典藏古籍刻印凭照 ❖'}
                      </div>
                      <div className="text-[11px] tracking-wide font-bold">
                        {node?.meta?.subtext || 'ATELIER D\'ART & RELIURE ANCIENNE · 铜版蚀刻工坊'}
                      </div>
                      <div className="text-[9px] text-gray-600 font-mono">
                        {node?.meta?.note || 'Est. 1872 · 采用100%纯手工长纤维无酸棉纸'}
                      </div>
                    </div>
                  );
                })()}

                {/* Latin Motto Box */}
                {(() => {
                  const node = getNode('node-702') || activeCopy.nodes[1];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`p-1.5 border border-double border-[#111111] text-center font-mono cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="text-[11px] font-bold tracking-wider">
                        {node?.text || '╔════ “PER ASPERA AD ASTRA” ════╗'}
                      </div>
                      <div className="text-[9px] text-gray-700 mt-0.5">
                        {node?.meta?.subtext || '循此苦旅，以达星辰 · 藏书持有人私家印版'}
                      </div>
                      <div className="text-[8px] text-gray-500">
                        {node?.meta?.note || '藏家姓名: Prof. Julian Vance · 编号: NO. 042/100'}
                      </div>
                    </div>
                  );
                })()}

                {/* Engraving work matrix */}
                {(() => {
                  const node = getNode('node-703') || activeCopy.nodes[2];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`flex flex-col text-xs font-mono cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="border-b border-[#111111] pb-1 text-[10.5px] font-bold text-center">
                        ~ 手工铜版雕刻及装帧工序明细 ~
                      </div>
                      <div className="flex flex-col divide-y divide-dotted divide-gray-300 py-1 text-[10px]">
                        <div className="flex justify-between py-1">
                          <span>手工皮面精装《神曲》孤本修复</span>
                          <span className="font-bold">¥ 1,200.00</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span>18世纪铜版藏书票定制刻铜 (50枚)</span>
                          <span className="font-bold">¥ 680.00</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span>天然植物烫金纯金箔压印工艺</span>
                          <span className="font-bold">¥ 260.00</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Total */}
                {(() => {
                  const node = getNode('node-704') || activeCopy.nodes[3];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`border-t-2 border-[#111111] pt-1.5 flex justify-between font-mono font-bold text-xs cursor-pointer p-1 rounded transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <span>{node?.text || '工坊造价结付: ¥ 2,140.00'}</span>
                      <span className="text-[10px] text-gray-500 font-normal">纯金箔押金已扣</span>
                    </div>
                  );
                })()}

                {/* Archival guarantee */}
                {(() => {
                  const node = getNode('node-705') || activeCopy.nodes[4];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`p-1.5 border border-dashed border-[#111111] text-center font-mono text-[9px] cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="font-bold">
                        {node?.text || '✦ 典藏级承诺: 无酸防虫防潮，耐光质保逾三百年 ✦'}
                      </div>
                      <div className="text-gray-500 mt-0.5">
                        {node?.meta?.subtext || '工坊大师签字: M. Jean-Luc Roux (首席刻铜师)'}
                      </div>
                    </div>
                  );
                })()}

                {/* Wax seal */}
                {(() => {
                  const node = getNode('node-706') || activeCopy.nodes[5];
                  const isSel = selectedNodeId === node?.id;
                  return (
                    <div
                      onClick={() => onSelectNode(node?.id || '')}
                      className={`mt-1 p-1 bg-[#111111] text-white text-center font-mono text-[9.5px] cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <div className="font-bold tracking-widest">
                        {node?.text || '⚜ FIRE-WAX SEAL & ARCHIVE TIMESTAMP ⚜'}
                      </div>
                      <div className="text-[8px] text-gray-300 mt-0.5">
                        {node?.meta?.note || '档案存卷编号: VANC-COLLECTION-2026-OCT'}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}

            {/* Secondary Copies (Number > 1) Renderer */}
            {activeCopy.number > 1 && (
              <div className="flex flex-col gap-2">
                {activeCopy.containers && activeCopy.containers.length > 0 ? (
                  activeCopy.containers.map((c) => {
                    const cNodes = activeCopy.nodes.filter(
                      (n) => c.nodeIds.includes(n.id) || n.containerId === c.id
                    );
                    const isContainerActive = activeContainerId === c.id;

                    return (
                      <div
                        key={c.id}
                        onClick={() => {
                          if (onSelectContainer) onSelectContainer(c.id);
                          if (cNodes[0]) onSelectNode(cNodes[0].id);
                        }}
                        className={`p-2 rounded border transition-all cursor-pointer ${
                          isContainerActive ? 'ring-2 ring-amber-500 border-amber-500 bg-amber-50/20' : 'border-gray-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[9px] font-mono text-gray-400 mb-1 pb-1 border-b border-gray-100">
                          <span className="font-bold text-gray-700">[{c.tag}] {c.name}</span>
                          <span>Dot {c.startDotRow}~{c.startDotRow + c.heightDots}</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          {cNodes.map((n) => {
                            const isNodeActive = selectedNodeId === n.id;
                            const alignClass =
                              n.align === 'center'
                                ? 'text-center'
                                : n.align === 'right'
                                ? 'text-right'
                                : 'text-left';
                            const scaleClass =
                              n.scale === '3x'
                                ? 'text-base font-extrabold tracking-wider'
                                : n.scale === '2x'
                                ? 'text-sm font-bold'
                                : 'text-xs';

                            return (
                              <div
                                key={n.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onSelectContainer) onSelectContainer(c.id);
                                  onSelectNode(n.id);
                                }}
                                className={`p-2 rounded transition-all cursor-pointer ${
                                  isNodeActive ? 'ring-2 ring-black ring-offset-1' : ''
                                } ${
                                  n.invertPrint
                                    ? 'bg-[#111111] text-[#ffffff]'
                                    : n.wrapStyle === 'stamp_voucher'
                                    ? 'border border-dashed border-[#111111] bg-white p-2.5'
                                    : n.wrapStyle === 'standard_border'
                                    ? 'border border-[#111111] bg-white p-2'
                                    : 'p-1.5'
                                }`}
                              >
                                {/* BARCODE rendering */}
                                {n.type === 'BARCODE' ? (
                                  <div className="flex flex-col items-center gap-1 my-1">
                                    <div className="flex items-center justify-center h-10 w-full max-w-[220px] bg-white px-2 py-1 border border-dashed border-gray-300">
                                      <div className="flex items-end justify-center h-full gap-[2px] w-full">
                                        {[2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3, 1, 2, 3, 1, 2].map(
                                          (w, i) => (
                                            <div
                                              key={i}
                                              className="bg-black h-full"
                                              style={{ width: `${w * 1.5}px` }}
                                            ></div>
                                          )
                                        )}
                                      </div>
                                    </div>
                                    <span className="font-mono text-[10px] tracking-widest text-slate-800 font-bold">
                                      *{n.text}*
                                    </span>
                                    {n.meta?.subtext && (
                                      <span className="font-mono text-[9px] text-slate-500">
                                        {n.meta.subtext}
                                      </span>
                                    )}
                                  </div>
                                ) : n.type === 'QR2D' ? (
                                  /* QR2D rendering */
                                  <div className="flex flex-col items-center gap-1 my-1">
                                    <div className="w-16 h-16 bg-white border border-gray-300 p-1 flex items-center justify-center shadow-2xs">
                                      <svg viewBox="0 0 24 24" className="w-full h-full text-black" fill="currentColor">
                                        <path d="M2 2h8v8H2V2zm2 2v4h4V4H4zm10-2h8v8h-8V2zm2 2v4h4V4h-4zM2 14h8v8H2v-8zm2 2v4h4v-4H4zm14 0h4v2h-4v-2zm-4 0h2v4h-2v-4zm4 4h4v2h-4v-2zm-2 2h2v2h-2v-2zm-2-4h2v2h-2v-2zm0 4h2v2h-2v-2zm6-8h2v2h-2v-2z" />
                                      </svg>
                                    </div>
                                    <span className="font-mono text-[9px] text-slate-500 truncate max-w-[220px]">
                                      {n.text}
                                    </span>
                                  </div>
                                ) : (
                                  /* Standard text or grid rendering */
                                  <div className={alignClass}>
                                    <div
                                      className={`${scaleClass} ${
                                        n.doubleStrike ? 'font-black tracking-tight' : 'font-medium'
                                      } whitespace-pre-line`}
                                    >
                                      {n.text}
                                    </div>
                                    {n.meta?.subtext && (
                                      <div
                                        className={`text-[10px] mt-0.5 ${
                                          n.invertPrint ? 'text-slate-300' : 'text-slate-600'
                                        }`}
                                      >
                                        {n.meta.subtext}
                                      </div>
                                    )}
                                    {n.meta?.note && (
                                      <div
                                        className={`text-[9px] mt-0.5 font-mono ${
                                          n.invertPrint ? 'text-slate-400' : 'text-slate-400'
                                        }`}
                                      >
                                        {n.meta.note}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  activeCopy.nodes.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => onSelectNode(n.id)}
                      className={`p-2 rounded text-center cursor-pointer transition-all ${
                        selectedNodeId === n.id ? 'ring-2 ring-black' : ''
                      } ${n.invertPrint ? 'bg-black text-white' : 'border border-black'}`}
                    >
                      <div className="font-bold text-xs">{n.text}</div>
                      {n.meta?.subtext && <div className="text-[10px] opacity-80">{n.meta.subtext}</div>}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Bottom Feed White Space (ESC d n) */}
            <div style={{ height: `${settings.cutFeedRows * 8}px` }}></div>
          </div>
            );
          })()}

          {/* Bottom Jagged Serrated Tear Edge */}
          <div className="w-full h-3 bg-white -mb-2 overflow-hidden flex border-b border-gray-200 tear-sawtooth-bottom"></div>
        </div>
      </div>
    </div>
  );
};
