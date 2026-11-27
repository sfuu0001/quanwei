import React, { useState } from 'react';
import {
  X,
  FileCode,
  Copy,
  Check,
  Download,
  Terminal,
  ExternalLink,
  Layers,
  Sparkles,
  Server,
  Cloud
} from 'lucide-react';
import { CLOUD_FUNCTION_TEMPLATES } from '../../utils/cloudbase';
import { copyTextToClipboard } from '../../utils/clipboard';
import { useToast } from '../ui/ToastContext';

interface CloudFunctionCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CloudFunctionCodeModal: React.FC<CloudFunctionCodeModalProps> = ({
  isOpen,
  onClose
}) => {
  const toast = useToast();
  const [selectedFnKey, setSelectedFnKey] = useState<keyof typeof CLOUD_FUNCTION_TEMPLATES>('USER_PROFILE');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentTemplate = CLOUD_FUNCTION_TEMPLATES[selectedFnKey];

  const handleCopyCode = async (text: string, label: string) => {
    await copyTextToClipboard(text);
    setCopiedKey(label);
    toast.success('代码已复制到剪贴板', label);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleDownloadZipOrFiles = () => {
    const element = document.createElement('a');
    const file = new Blob([currentTemplate.indexJs], { type: 'text/javascript' });
    element.href = URL.createObjectURL(file);
    element.download = `${currentTemplate.name}_index.js`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    toast.success('云函数文件已下载', `${currentTemplate.name}_index.js`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-normal">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/60 backdrop-blur-xs cursor-pointer" onClick={onClose} />

      {/* Modal Container */}
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-[#E2E2DF] flex flex-col max-h-[88vh] overflow-hidden">
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-[#001020] via-[#111827] to-[#001020] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#1c5598]/20 border border-[#7f9fc4]/40 text-[#7f9fc4] flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-sm sm:text-base text-white tracking-tight">
                腾讯云开发 (TCB) 云函数即用部署源码
              </h3>
              <p className="text-[11px] text-[#A8A6A1]">
                包含个人资料同步、多端订单拉取、订单创建与退款 Node.js 源码
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Function Tabs */}
        <div className="px-3 py-2 bg-[#FCFCFB] border-b border-[#E2E2DF] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {Object.entries(CLOUD_FUNCTION_TEMPLATES).map(([key, template]) => {
            const isSelected = selectedFnKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedFnKey(key as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-black text-white shadow-xs'
                    : 'bg-white text-[#71767B] border border-[#E2E2DF] hover:bg-[#F6F6F4]'
                }`}
              >
                <Terminal className={`w-3 h-3 ${isSelected ? 'text-[#7fae76]' : 'text-[#A8A6A1]'}`} />
                <span>{template.name}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="p-4 overflow-y-auto max-h-[58vh] space-y-3">
          {/* Function Description & Actions */}
          <div className="p-3 bg-[#FCFCFB] rounded-2xl border border-[#E2E2DF] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-sans font-black text-[#244c35] bg-[#edf3ec] px-2 py-0.5 rounded border border-[#c4dcbc]">
                  {currentTemplate.name}
                </span>
                <span className="font-bold text-black">{currentTemplate.description}</span>
              </div>
              <span className="text-[10px] text-[#A8A6A1] block mt-1">
                Node.js 16/18/20 · 腾讯云开发 CloudBase 原生支持
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadZipOrFiles}
                className="px-2.5 py-1 bg-white hover:bg-[#F6F6F4] text-black border border-[#D3D1CB] rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>下载 index.js</span>
              </button>

              <button
                type="button"
                onClick={() => handleCopyCode(currentTemplate.indexJs, 'index.js')}
                className="px-3 py-1 bg-black hover:bg-[#37352F] text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
              >
                {copiedKey === 'index.js' ? (
                  <>
                    <Check className="w-3 h-3 text-[#7fae76]" />
                    <span>已复制</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>复制代码</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Code Viewer: index.js */}
          <div className="rounded-2xl border border-[#37352F] bg-[#121314] overflow-hidden text-white font-sans text-xs">
            <div className="px-3 py-2 bg-[#111827] border-b border-[#37352F] flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[#A8A6A1] text-[11px]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ba1a1a]/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#c26d00]/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#4d7a45]/80" />
                <span className="ml-2 text-[#D3D1CB] font-bold">{currentTemplate.name}/index.js</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopyCode(currentTemplate.indexJs, 'index.js')}
                className="text-[10px] text-[#A8A6A1] hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>复制 index.js</span>
              </button>
            </div>
            <pre className="p-3.5 overflow-x-auto text-[11px] leading-relaxed text-[#a3c79a]/90 font-sans select-text">
              {currentTemplate.indexJs}
            </pre>
          </div>

          {/* Quick Deployment Guide Accordion */}
          <div className="p-3 bg-[#eef3fa]/60 border border-[#c9d8ec] rounded-2xl text-xs space-y-1.5 text-[#0e2847]">
            <div className="font-bold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#1a4d88]" />
              <span>3 步极速部署指南 (腾讯云控制台)</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[11px] text-[#113258] pl-1">
              <li>打开腾讯云控制台 - 进入对应「云开发 CloudBase 环境」</li>
              <li>点击左侧菜单「云函数」- 点击「新建云函数」- 名称输入 <span className="font-sans font-bold bg-white px-1 py-0.2 rounded">{currentTemplate.name}</span></li>
              <li>将上方代码粘贴进 <span className="font-sans bg-white px-1 py-0.2 rounded">index.js</span> 并点击「保存并部署」即可立即生效！</li>
            </ol>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 bg-[#FCFCFB] border-t border-[#E2E2DF] flex items-center justify-between">
          <span className="text-[11px] text-[#8A9096]">
            双轨安全机制：若云端未部署，应用将无感降级为本地持久化双向驱动
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-black hover:bg-[#37352F] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            知道了
          </button>
        </div>
      </div>
    </div>
  );
};
