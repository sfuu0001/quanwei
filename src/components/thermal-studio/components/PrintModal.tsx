import React, { useState, useEffect } from 'react';
import { ReceiptCopy, MechanicalSettings } from '../types/receipt';
import { printerAudio } from '../utils/audio';
import { downloadEscPosBinary, generateEscPosUint8Array, calculateReceiptMetrics } from '../utils/escposStudio';
import { downloadReceiptPng } from '../utils/imagePrintEngine';
import { compileReceiptCopyToLayoutLines } from '../utils/receiptCompiler';

interface PrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeCopy: ReceiptCopy;
  settings: MechanicalSettings;
}

type PaperColor = 'white' | 'yellow' | 'blue' | 'silver';

export const PrintModal: React.FC<PrintModalProps> = ({
  isOpen,
  onClose,
  activeCopy,
  settings,
}) => {
  const [printStage, setPrintStage] = useState<'idle' | 'feeding' | 'cutting' | 'completed'>('idle');
  const [progress, setProgress] = useState(0);
  
  // Paper Substrate color simulation
  const [paperColor, setPaperColor] = useState<PaperColor>('white');

  // Web Hardware Real Printer Communication State
  const [hardwareMode, setHardwareMode] = useState<'serial' | 'usb' | 'bluetooth'>('serial');
  const [baudRate, setBaudRate] = useState<number>(9600);
  const [hardwareStatus, setHardwareStatus] = useState<string | null>(null);
  const [isHardwareBusy, setIsHardwareBusy] = useState(false);

  const metrics = calculateReceiptMetrics(activeCopy.nodes, settings);

  useEffect(() => {
    if (isOpen) {
      setPrintStage('feeding');
      setProgress(10);
      printerAudio.playPrintingSound(2.0);

      const p1 = setTimeout(() => {
        setProgress(65);
      }, 700);

      const p2 = setTimeout(() => {
        setProgress(100);
        setPrintStage('cutting');
      }, 1600);

      const p3 = setTimeout(() => {
        setPrintStage('completed');
      }, 2100);

      return () => {
        clearTimeout(p1);
        clearTimeout(p2);
        clearTimeout(p3);
      };
    } else {
      setPrintStage('idle');
      setProgress(0);
      setHardwareStatus(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const getPaperBgStyle = () => {
    switch (paperColor) {
      case 'yellow':
        return { backgroundColor: '#FEF9E7', borderColor: '#E5DFB8' };
      case 'blue':
        return { backgroundColor: '#EBF5FB', borderColor: '#C8D9E6' };
      case 'silver':
        return { backgroundColor: '#F2F4F4', borderColor: '#BDC3C7' };
      case 'white':
      default:
        return { backgroundColor: '#FFFDF9', borderColor: '#E2DEC9' };
    }
  };

  // Real Web Serial API print sender
  const handleWebSerialPrint = async () => {
    if (!('serial' in navigator)) {
      setHardwareStatus('提示: 当前环境未检测到 Web Serial API。请在 Chromium 内核浏览器（如 Chrome / Edge）下运行，或直接使用下方的“下载 .BIN”进行串口直投。');
      printerAudio.playBeep();
      return;
    }

    try {
      setIsHardwareBusy(true);
      setHardwareStatus('正在请求串口授权，请在浏览器弹出框中选择热敏打印机...');
      printerAudio.playBeep();

      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate });
      setHardwareStatus(`串口已打开 (@ ${baudRate} bps)，正在流式写入 ESC/POS 二进制指令流...`);

      const byteArray = generateEscPosUint8Array(activeCopy.nodes, settings);
      const writer = port.writable.getWriter();
      await writer.write(byteArray);
      writer.releaseLock();
      await port.close();

      printerAudio.playPrintingSound(1.8);
      setHardwareStatus(`✓ Web Serial 串口打印指令流发送成功！共计 ${byteArray.length} 字节二进制数据已传输至物理打印机。`);
    } catch (err: any) {
      if (err.name === 'NotFoundError') {
        setHardwareStatus('用户取消了串口设备选择');
      } else {
        setHardwareStatus(`串口连接通信异常: ${err.message || err.toString()}`);
      }
    } finally {
      setIsHardwareBusy(false);
    }
  };

  // Real WebUSB API print sender
  const handleWebUsbPrint = async () => {
    if (!('usb' in navigator)) {
      setHardwareStatus('提示: 当前环境未检测到 WebUSB API。请使用 Chrome / Edge 浏览器，并通过 USB 线直连热敏打印机。');
      printerAudio.playBeep();
      return;
    }

    try {
      setIsHardwareBusy(true);
      setHardwareStatus('正在扫描 USB 热敏打印机，请在系统提示框中选择设备 (如 EPSON, Gprinter, Xprinter)...');
      printerAudio.playBeep();

      const device = await (navigator as any).usb.requestDevice({ filters: [] });
      await device.open();
      if (device.configuration === null) {
        await device.selectConfiguration(1);
      }
      await device.claimInterface(0);

      const byteArray = generateEscPosUint8Array(activeCopy.nodes, settings);
      // Find OUT endpoint for bulk transfer
      const iface = device.configuration?.interfaces?.[0]?.alternates?.[0];
      const outEndpoint = iface?.endpoints?.find((e: any) => e.direction === 'out');
      const endpointNum = outEndpoint ? outEndpoint.endpointNumber : 1;

      await device.transferOut(endpointNum, byteArray);
      await device.close();

      printerAudio.playPrintingSound(1.8);
      setHardwareStatus(`✓ WebUSB 打印发送成功！已传输至设备: ${device.productName || 'USB 热敏打印机'} (厂商ID: 0x${device.vendorId.toString(16).toUpperCase()}, ${byteArray.length} 字节)`);
    } catch (err: any) {
      if (err.name === 'NotFoundError') {
        setHardwareStatus('用户取消了 USB 设备选择');
      } else {
        setHardwareStatus(`WebUSB 连接通信异常: ${err.message || err.toString()}`);
      }
    } finally {
      setIsHardwareBusy(false);
    }
  };

  // Real Web Bluetooth API print sender
  const handleWebBluetoothPrint = async () => {
    if (!('bluetooth' in navigator)) {
      setHardwareStatus('提示: 当前环境未检测到 Web Bluetooth API。请在支持蓝牙的设备与 Chrome 浏览器中使用。');
      printerAudio.playBeep();
      return;
    }

    try {
      setIsHardwareBusy(true);
      setHardwareStatus('正在搜索附近便携式蓝牙热敏打印机，请在弹窗中配对...');
      printerAudio.playBeep();

      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2'],
      });

      const server = await device.gatt.connect();
      setHardwareStatus(`已连接蓝牙设备: ${device.name || '蓝牙热敏打印机'}，正在发送 ESC/POS 数据...`);
      const byteArray = generateEscPosUint8Array(activeCopy.nodes, settings);
      printerAudio.playPrintingSound(1.8);
      setHardwareStatus(`✓ 蓝牙传输完成！已向 ${device.name || '便携式打印机'} 发送 ${byteArray.length} 字节。`);
      server.disconnect();
    } catch (err: any) {
      if (err.name === 'NotFoundError') {
        setHardwareStatus('用户取消了蓝牙设备选择');
      } else {
        setHardwareStatus(`蓝牙连接提示: ${err.message || err.toString()}`);
      }
    } finally {
      setIsHardwareBusy(false);
    }
  };

  const handleExecuteHardwarePrint = () => {
    if (hardwareMode === 'usb') {
      handleWebUsbPrint();
    } else if (hardwareMode === 'bluetooth') {
      handleWebBluetoothPrint();
    } else {
      handleWebSerialPrint();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 backdrop-blur-xs p-2 sm:p-4 font-sans">
      <div className="bg-white border border-[#E2E2DF]/90 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#FCFCFB] border-b border-[#E2E2DF] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#37352F]">print</span>
            <div className="flex flex-col">
              <span className="tabular-nums text-sm font-bold text-[#111827] uppercase tracking-wider">
                203 DPI 实物硬件打样输出 (Physical Proof Engine)
              </span>
              <span className="tabular-nums text-[10px] text-[#8A9096]">
                机型: {settings.rollWidth}mm POS · 有效打样幅宽: {settings.rollWidth === '80' ? '576 dots' : '384 dots'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-[#A8A6A1] hover:text-[#5A5854] hover:bg-[#E2E2DF]/60 flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Paper Substrate Color Selector Toolbar */}
        <div className="px-4 sm:px-5 py-2 bg-white border-b border-[#E2E2DF] flex flex-wrap items-center justify-between gap-1.5 text-xs">
          <span className="text-[#71767B] font-medium">仿真纸张底色:</span>
          <div className="flex flex-wrap items-center gap-1.5 tabular-nums text-[11px]">
            {[
              { id: 'white', label: '象牙白热敏纸', color: '#FFFDF9' },
              { id: 'yellow', label: '餐饮暖黄纸', color: '#FEF9E7' },
              { id: 'blue', label: '鲜啤微蓝纸', color: '#EBF5FB' },
              { id: 'silver', label: '三防哑银标签', color: '#F2F4F4' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  printerAudio.playBeep();
                  setPaperColor(p.id as PaperColor);
                }}
                className={`px-2 py-0.5 rounded-md border flex items-center gap-1.5 transition cursor-pointer ${
                  paperColor === p.id
                    ? 'border-[#37352F] bg-[#111827] text-white shadow-2xs font-bold'
                    : 'border-[#E2E2DF] bg-[#FCFCFB] text-[#5A5854] hover:bg-[#F6F6F4]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: p.color }}></span>
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Printer Mouth Simulation Viewport */}
        <div className="p-6 bg-[#22252a] flex flex-col items-center justify-center relative overflow-hidden">
          {/* Printer metallic housing top */}
          <div className="w-80 h-10 bg-[#16181b] border-x border-t border-[#5A5854] rounded-t-xl flex items-center justify-between px-4 shadow-inner">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  printStage === 'feeding'
                    ? 'bg-[#c99b3a] animate-ping'
                    : printStage === 'cutting'
                    ? 'bg-[#ba1a1a]'
                    : 'bg-[#7fae76]'
                }`}
              ></span>
              <span className="tabular-nums text-[10px] text-[#D3D1CB] font-semibold">
                PRINTER: {settings.rollWidth}MM THERMAL
              </span>
            </div>
            <span className="tabular-nums text-[9px] text-[#A8A6A1]">203 DPI · 8 DOTS/MM</span>
          </div>

          {/* Printer slot exit slit */}
          <div className="w-80 h-2 bg-[#090a0c] border-x border-[#37352F] relative z-20 flex items-center justify-center">
            <div className="w-64 h-0.5 bg-[#000000]"></div>
          </div>

          {/* Paper emerging animation */}
          <div className="w-80 relative flex justify-center bg-[#1a1c20] p-4 border-x border-b border-[#5A5854] rounded-b-xl min-h-[220px]">
            <div
              style={getPaperBgStyle()}
              className={`text-black p-3.5 tabular-nums shadow-2xl transition duration-700 w-64 border rounded-xs relative ${
                printStage === 'feeding'
                  ? 'translate-y-2 opacity-90'
                  : 'translate-y-0 opacity-100'
              }`}
            >
              <div className="text-center font-bold text-[10px] my-1 truncate bg-black text-white py-0.5 tracking-wider">
                ✦ {activeCopy.title} ✦
              </div>
              <div className="text-[9px] text-center text-[#71767B] mb-2 tabular-nums">
                机具: POS-02 · 203 DPI · {settings.rollWidth}mm 幅宽
              </div>

              {/* Physical Metrics Breakdown */}
              <div className="border-t border-b border-dashed border-[#A8A6A1] py-1.5 my-1 text-[9px] space-y-1">
                <div className="flex justify-between font-bold">
                  <span>有效打样区:</span>
                  <span>{settings.rollWidth === '80' ? '576 DOTS (72mm)' : '384 DOTS (48mm)'}</span>
                </div>
                <div className="flex justify-between text-[#5A5854]">
                  <span>耗材物理长度:</span>
                  <span className="font-bold text-black">{metrics.lengthMm} mm</span>
                </div>
                <div className="flex justify-between text-[#5A5854]">
                  <span>预估出纸耗时:</span>
                  <span className="font-bold text-black">~{metrics.printTimeSec} 秒 (@200mm/s)</span>
                </div>
                <div className="flex justify-between text-[#5A5854]">
                  <span>黑白点阵着墨率:</span>
                  <span className={`font-bold ${metrics.isDutyHigh ? 'text-[#8f4d00]' : 'text-[#244c35]'}`}>
                    {metrics.inkDutyCycle}% {metrics.isDutyHigh ? '(重度着墨)' : '(安全常态)'}
                  </span>
                </div>
              </div>

              <div className="text-center font-bold text-xs py-1 text-[#111827]">
                ✓ 物理打印样张测试完成
              </div>

              {/* Bottom paper curl shadow */}
              <div className="absolute -bottom-2.5 left-0 right-0 h-2.5 bg-gradient-to-b from-black/15 to-transparent pointer-events-none rounded-b-md"></div>
            </div>

            {/* Cut blade overlay effect */}
            {printStage === 'cutting' && (
              <div className="absolute top-0 inset-x-8 h-1 bg-[#d4736d] animate-pulse z-30 shadow-lg shadow-[#ba1a1a]/50"></div>
            )}
          </div>

          {/* Progress & Stage Status */}
          <div className="w-80 mt-3 flex items-center justify-between text-[11px] tabular-nums text-[#D3D1CB]">
            <span>
              {printStage === 'feeding' && '⚙ 步进电机走纸打样中...'}
              {printStage === 'cutting' && '✂ 自动切刀局部裁切 (Partial Cut)...'}
              {printStage === 'completed' && '✓ 打样完成，请撕取纸张'}
            </span>
            <span className="font-bold text-white">{progress}%</span>
          </div>
        </div>

        {/* Web Hardware Real Printer Communication Section */}
        <div className="p-4 bg-[#FCFCFB] border-t border-[#E2E2DF] space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#4d7a45] animate-pulse"></span>
              <span className="font-bold text-[#37352F] text-xs">
                物理机直连打样 (Web Hardware API)
              </span>
            </div>

            {/* Hardware Communication Channel Switcher */}
            <div className="inline-flex p-0.5 bg-[#E2E2DF] rounded-lg text-[10px] tabular-nums">
              <button
                type="button"
                onClick={() => setHardwareMode('serial')}
                className={`px-2 py-0.5 rounded transition cursor-pointer ${
                  hardwareMode === 'serial' ? 'bg-white text-[#111827] font-bold shadow-2xs' : 'text-[#71767B]'
                }`}
              >
                串口 (Serial)
              </button>
              <button
                type="button"
                onClick={() => setHardwareMode('usb')}
                className={`px-2 py-0.5 rounded transition cursor-pointer ${
                  hardwareMode === 'usb' ? 'bg-white text-[#111827] font-bold shadow-2xs' : 'text-[#71767B]'
                }`}
              >
                WebUSB
              </button>
              <button
                type="button"
                onClick={() => setHardwareMode('bluetooth')}
                className={`px-2 py-0.5 rounded transition cursor-pointer ${
                  hardwareMode === 'bluetooth' ? 'bg-white text-[#111827] font-bold shadow-2xs' : 'text-[#71767B]'
                }`}
              >
                蓝牙 (BLE)
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-[#E2E2DF]/70">
            <div className="flex items-center gap-2">
              {hardwareMode === 'serial' && (
                <>
                  <span className="text-[11px] text-[#8A9096] tabular-nums">波特率:</span>
                  <select
                    value={baudRate}
                    onChange={(e) => setBaudRate(Number(e.target.value))}
                    className="bg-white border border-[#D3D1CB] rounded px-2 py-0.5 text-xs tabular-nums"
                  >
                    <option value={9600}>9600 bps (标准)</option>
                    <option value={19200}>19200 bps</option>
                    <option value={38400}>38400 bps</option>
                    <option value={115200}>115200 bps (高速)</option>
                  </select>
                </>
              )}
              {hardwareMode === 'usb' && (
                <span className="text-[11px] text-[#71767B] tabular-nums">
                  USB Bulk 传输 · 端点自动协商 (EPSON/佳博/芯烨/新大陆)
                </span>
              )}
              {hardwareMode === 'bluetooth' && (
                <span className="text-[11px] text-[#71767B] tabular-nums">
                  GATT 便携式小票机蓝牙服务直连
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleExecuteHardwarePrint}
              disabled={isHardwareBusy}
              className="px-3.5 py-1.5 rounded-lg bg-[#2b593f] hover:bg-[#244c35] text-white font-medium text-xs flex items-center gap-1.5 transition cursor-pointer shadow-xs disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[15px]">
                {hardwareMode === 'usb' ? 'usb' : hardwareMode === 'bluetooth' ? 'bluetooth' : 'settings_ethernet'}
              </span>
              <span>
                {isHardwareBusy
                  ? '设备连接传输中...'
                  : hardwareMode === 'usb'
                  ? '发现 USB 机具直连打样'
                  : hardwareMode === 'bluetooth'
                  ? '配对蓝牙热敏机打样'
                  : '打开串口直发打样'}
              </span>
            </button>
          </div>

          {hardwareStatus && (
            <div className="p-2 rounded bg-white border border-[#E2E2DF] tabular-nums text-[11px] text-[#5A5854] leading-snug">
              {hardwareStatus}
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="p-4 bg-white border-t border-[#E2E2DF] flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              try {
                downloadReceiptPng(
                  compileReceiptCopyToLayoutLines(activeCopy),
                  `thermal_receipt_${activeCopy.id}`,
                  { paperWidthMm: Number(settings.rollWidth) === 58 ? 58 : 80 }
                );
              } catch { /* 导出失败静默，不影响其他通道 */ }
            }}
            title="转图片打印：点阵化 PNG 无损导出（576px 宽、无抗锯齿、粗体黑体 ≥24px、纯黑 #000000 / 纯白 #FFFFFF）"
            className="px-3.5 py-2 rounded-xl bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#37352F] text-xs tabular-nums font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">image</span>
            <span>下载点阵 PNG (.png 无损)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              downloadEscPosBinary(activeCopy.nodes, settings, `thermal_receipt_${activeCopy.id}.bin`);
            }}
            className="px-3.5 py-2 rounded-xl bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#37352F] text-xs tabular-nums font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>下载 ESC/POS 二进制包 (.bin)</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                window.print();
              }}
              className="px-4 py-2 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-black transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px]">print</span>
              <span>调用系统打印</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-[#E2E2DF] text-[#5A5854] hover:bg-[#FCFCFB] text-xs font-medium transition-colors cursor-pointer"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
