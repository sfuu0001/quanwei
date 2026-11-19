import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  ReceiptCopy,
  ReceiptNode,
  AestheticPreset,
  MechanicalSettings,
  RollWidth,
  FontType,
  RenderMode,
  TemplateSuite,
  ReceiptContainer,
} from './types/receipt';
import {
  INITIAL_COPIES,
  INITIAL_PRESETS,
  INITIAL_MECHANICAL_SETTINGS,
  TEMPLATE_SUITES,
} from './data/receiptTemplates';
import { Header } from './components/Header';
import { ReceiptViewport } from './components/ReceiptViewport';
import { MechanicalPanel } from './components/MechanicalPanel';
import { NodeInspectorPanel } from './components/NodeInspectorPanel';
import { SolidDockFooter, DockTab } from './components/SolidDockFooter';
import { LeftVerticalDock } from './components/LeftVerticalDock';
import { FooterTelemetry } from './components/FooterTelemetry';
import { PrintModal } from './components/PrintModal';
import { EscposHexModal } from './components/EscposHexModal';
import { TourModal } from './components/TourModal';
import { SavePresetModal } from './components/SavePresetModal';
import { ShowcaseModal } from './components/ShowcaseModal';
import { printerAudio } from './utils/audio';

export default function App() {
  const [suites, setSuites] = useState<TemplateSuite[]>(TEMPLATE_SUITES);
  const [activeSuiteId, setActiveSuiteId] = useState<string>('suite-1');
  const activeSuite = suites.find((s) => s.id === activeSuiteId) || suites[0];

  const [copies, setCopies] = useState<ReceiptCopy[]>(activeSuite.copies);
  const [activeCopyId, setActiveCopyId] = useState<string>(activeSuite.copies[0].id);
  const [activeContainerId, setActiveContainerId] = useState<string>(
    activeSuite.copies[0].containers?.[0]?.id || 'c-head-1'
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    activeSuite.copies[0].nodes[0]?.id || 'n-101'
  );

  const [presets, setPresets] = useState<AestheticPreset[]>(INITIAL_PRESETS);
  const [activePresetId, setActivePresetId] = useState<string>('p1');
  const [settings, setSettings] = useState<MechanicalSettings>(INITIAL_MECHANICAL_SETTINGS);

  // Dock 导航布局状态：'left' (左侧竖向) | 'bottom' (底部横向)
  const [dockPosition, setDockPosition] = useState<'left' | 'bottom'>('left');
  const [isLeftDockExpanded, setIsLeftDockExpanded] = useState<boolean>(true);

  // Bottom / Vertical Dock Tab
  const [activeDockTab, setActiveDockTab] = useState<DockTab>('copies');

  // Modals state
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [isHexOpen, setIsHexOpen] = useState(false);
  const [isSavePresetOpen, setIsSavePresetOpen] = useState(false);
  const [isShowcaseOpen, setIsShowcaseOpen] = useState(false);

  // Toast notification state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  // Active Copy & Node
  const activeCopy = copies.find((c) => c.id === activeCopyId) || copies[0];
  const selectedNode = activeCopy.nodes.find((n) => n.id === selectedNodeId) || activeCopy.nodes[0];

  // Select suite handler (穿透模板主入口总控)
  const handleSelectSuite = (suiteId: string) => {
    const targetSuite = suites.find((s) => s.id === suiteId);
    if (!targetSuite) return;
    setActiveSuiteId(suiteId);
    setCopies(targetSuite.copies);
    const firstCopy = targetSuite.copies[0];
    if (firstCopy) {
      setActiveCopyId(firstCopy.id);
      setSelectedNodeId(firstCopy.nodes[0]?.id || '');
      if (firstCopy.containers && firstCopy.containers[0]) {
        setActiveContainerId(firstCopy.containers[0].id);
      }
    }
    // Auto sync preset tokens
    const matchedPreset = presets.find((p) => p.screenId === targetSuite.screenId);
    if (matchedPreset) {
      setActivePresetId(matchedPreset.id);
    }
    setSettings((prev) => ({
      ...prev,
      fontType: targetSuite.fontType,
      lineSpacingPx: targetSuite.lineSpacing,
      fontSizePt: targetSuite.fontSizePt,
      tableScale: targetSuite.tableScale,
    }));
    showToast(`已穿透切换至套系: ${targetSuite.title} (${targetSuite.copies.length} 联别已加载)`);
  };

  // Select copy handler (经营联别切换)
  const handleSelectCopy = (copyId: string) => {
    setActiveCopyId(copyId);
    const targetCopy = copies.find((c) => c.id === copyId);
    if (targetCopy && targetCopy.nodes.length > 0) {
      setSelectedNodeId(targetCopy.nodes[0].id);
      if (targetCopy.containers && targetCopy.containers[0]) {
        setActiveContainerId(targetCopy.containers[0].id);
      }
      showToast(`已切换至联别: ${targetCopy.title}`);
    }
  };

  // Select container handler (一级结构网格选中)
  const handleSelectContainer = (containerId: string) => {
    setActiveContainerId(containerId);
    const targetContainer = activeCopy.containers?.find((c) => c.id === containerId);
    if (targetContainer && targetContainer.nodeIds.length > 0) {
      setSelectedNodeId(targetContainer.nodeIds[0]);
    }
  };

  // Select node handler (双向同步更新节点和容器)
  const handleSelectNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    const matchedContainer = activeCopy.containers?.find(
      (c) =>
        c.nodeIds.includes(nodeId) ||
        c.id === activeCopy.nodes.find((n) => n.id === nodeId)?.containerId
    );
    if (matchedContainer) {
      setActiveContainerId(matchedContainer.id);
    }
  };

  // Update selected node properties
  const handleUpdateNode = (updated: Partial<ReceiptNode>) => {
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        return {
          ...copy,
          nodes: copy.nodes.map((node) => {
            if (node.id === selectedNodeId) {
              return { ...node, ...updated };
            }
            return node;
          }),
        };
      })
    );
  };

  // Toggle invert print for specific node (GS B)
  const handleToggleNodeInvert = (nodeId: string) => {
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        return {
          ...copy,
          nodes: copy.nodes.map((node) => {
            if (node.id === nodeId) {
              const nextInvert = !node.invertPrint;
              return {
                ...node,
                invertPrint: nextInvert,
                wrapStyle: nextInvert ? 'black_invert_banner' : 'standard_border',
              };
            }
            return node;
          }),
        };
      })
    );
  };

  // Toggle double strike for specific node (ESC E)
  const handleToggleNodeStrike = (nodeId: string) => {
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        return {
          ...copy,
          nodes: copy.nodes.map((node) => {
            if (node.id === nodeId) {
              return { ...node, doubleStrike: !node.doubleStrike };
            }
            return node;
          }),
        };
      })
    );
  };

  // Update node text content directly
  const handleUpdateNodeText = (nodeId: string, text: string) => {
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        return {
          ...copy,
          nodes: copy.nodes.map((node) => {
            if (node.id === nodeId) {
              return { ...node, text };
            }
            return node;
          }),
        };
      })
    );
  };

  // Select preset handler
  const handleSelectPreset = (presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(presetId);
    setSettings((prev) => ({
      ...prev,
      fontType: preset.fontType,
      lineSpacingPx: preset.lineSpacing,
      fontSizePt: preset.fontSizePt,
      tableScale: preset.tableScale,
    }));

    if (selectedNode) {
      handleUpdateNode({
        wrapStyle: preset.primaryWrap,
        align: preset.align,
        invertPrint: preset.invertTable,
      });
    }
    showToast(`已应用美学预设: ${preset.name}`);
  };

  // Save new preset
  const handleSavePreset = (newPreset: AestheticPreset) => {
    setPresets((prev) => [newPreset, ...prev]);
    setActivePresetId(newPreset.id);
    showToast(`美学预设 "${newPreset.name}" 保存成功`);
  };

  // Reset presets
  const handleResetPreset = () => {
    printerAudio.playBeep();
    setPresets(INITIAL_PRESETS);
    setActivePresetId('p1');
    setSettings(INITIAL_MECHANICAL_SETTINGS);
    showToast('已重置所有美学预设与阻尼参数至工厂基准');
  };

  return (
    <div className="bg-white text-slate-800 font-sans text-xs antialiased selection:bg-slate-200 selection:text-slate-900 min-h-screen flex flex-col justify-between">
      {/* 顶部 Bento Header 导航条 */}
      <Header
        rollWidth={settings.rollWidth}
        setRollWidth={(w: RollWidth) => setSettings((prev) => ({ ...prev, rollWidth: w }))}
        fontType={settings.fontType}
        setFontType={(f: FontType) => setSettings((prev) => ({ ...prev, fontType: f }))}
        renderMode={settings.renderMode}
        setRenderMode={(m: RenderMode) => setSettings((prev) => ({ ...prev, renderMode: m }))}
        dockPosition={dockPosition}
        setDockPosition={(pos) => {
          setDockPosition(pos);
          showToast(`已切换至: ${pos === 'left' ? '左侧竖向布局' : '底部横向布局'}`);
        }}
        activeSuite={activeSuite}
        onOpenTour={() => setIsTourOpen(true)}
        onOpenPrint={() => setIsPrintOpen(true)}
        onOpenHex={() => setIsHexOpen(true)}
        onOpenShowcase={() => setIsShowcaseOpen(true)}
      />

      {/* 主工作区：左侧竖向 Dock + 主 Bento Grid 画布布局容器 */}
      <div className="flex-1 flex flex-row px-4 py-2 max-w-[1920px] mx-auto w-full gap-3.5 items-stretch min-h-0">
        {/* [左侧竖向 Dock]：当 dockPosition 为 'left' 时竖向呈现于工作区最左侧 */}
        {dockPosition === 'left' && (
          <LeftVerticalDock
            activeTab={activeDockTab}
            setActiveTab={setActiveDockTab}
            isExpanded={isLeftDockExpanded}
            setIsExpanded={setIsLeftDockExpanded}
            copies={copies}
            activeCopyId={activeCopyId}
            onSelectCopy={handleSelectCopy}
            presets={presets}
            activePresetId={activePresetId}
            onSelectPreset={handleSelectPreset}
            onSavePreset={() => setIsSavePresetOpen(true)}
            onResetPreset={handleResetPreset}
            activeCopy={activeCopy}
            selectedNodeId={selectedNodeId}
            onSelectNode={(nodeId) => setSelectedNodeId(nodeId)}
            onToggleNodeInvert={handleToggleNodeInvert}
            onToggleNodeStrike={handleToggleNodeStrike}
            onUpdateNodeText={handleUpdateNodeText}
            fontType={settings.fontType}
            setFontType={(f: FontType) => setSettings((prev) => ({ ...prev, fontType: f }))}
            settings={settings}
            setSettings={setSettings}
            onShowToast={showToast}
          />
        )}

        {/* 主画板网格：核心热敏小票视口 + 右侧阻尼控制 */}
        <main className="flex-1 min-w-0 flex flex-col mb-1 gap-2.5">
          <div className="grid grid-cols-12 gap-3.5 items-stretch h-full">
            {/* [中央核心 Bento 格]：占 7~8 列 (lg:col-span-7 xl:col-span-8) - 真实热敏小票 203 DPI 仿真视口 */}
            <div className="col-span-12 lg:col-span-7 xl:col-span-8 flex flex-col h-full">
              <ReceiptViewport
                copies={copies}
                activeCopy={activeCopy}
                activeContainerId={activeContainerId}
                onSelectContainer={handleSelectContainer}
                selectedNodeId={selectedNodeId}
                onSelectNode={handleSelectNode}
                onSelectCopy={handleSelectCopy}
                settings={settings}
                setSettings={setSettings}
              />
            </div>

            {/* [右侧控制区 Bento 分区]：占 4~5 列 (lg:col-span-5 xl:col-span-4) - 物理微调阻尼参数与节点属性调校，统一靠右对齐 */}
            <div className="col-span-12 lg:col-span-5 xl:col-span-4 flex flex-col gap-3.5 h-full items-end">
              {/* Bento: 物理微调阻尼参数 (Mechanical Sliders) */}
              <MechanicalPanel
                settings={settings}
                setSettings={setSettings}
              />

              {/* Bento: 节点属性调校 (Node Inspector) & 1:1 光栅样本 */}
              <div className="flex-1 flex flex-col items-end w-full">
                <NodeInspectorPanel
                  node={selectedNode}
                  onUpdateNode={handleUpdateNode}
                />
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* 当切换为 'bottom' 时展示底部悬浮卡片容器与 Dock 浮岛导航栏 */}
      {dockPosition === 'bottom' && (
        <SolidDockFooter
          activeTab={activeDockTab}
          setActiveTab={setActiveDockTab}
          copies={copies}
          activeCopyId={activeCopyId}
          onSelectCopy={handleSelectCopy}
          presets={presets}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
          onSavePreset={() => setIsSavePresetOpen(true)}
          onResetPreset={handleResetPreset}
          activeCopy={activeCopy}
          selectedNodeId={selectedNodeId}
          onSelectNode={(nodeId) => setSelectedNodeId(nodeId)}
          onToggleNodeInvert={handleToggleNodeInvert}
          onToggleNodeStrike={handleToggleNodeStrike}
          onUpdateNodeText={handleUpdateNodeText}
          fontType={settings.fontType}
          setFontType={(f: FontType) => setSettings((prev) => ({ ...prev, fontType: f }))}
          settings={settings}
          setSettings={setSettings}
          onShowToast={showToast}
        />
      )}

      {/* 底部硬件传感器与通讯遥测底栏 (在左侧竖向布局时常驻底部增强硬件质感) */}
      {dockPosition === 'left' && <FooterTelemetry />}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-24 right-6 z-50 bg-white/95 text-slate-800 px-4 py-2.5 rounded-xl shadow-lg border border-slate-200/90 font-mono text-xs flex items-center gap-2.5 backdrop-blur-sm animate-bounce">
          <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.4)]"></span>
          <span className="font-medium">{toastMessage}</span>
        </div>
      )}

      {/* 实物打样模态框 */}
      <PrintModal
        isOpen={isPrintOpen}
        onClose={() => setIsPrintOpen(false)}
        activeCopy={activeCopy}
        settings={settings}
      />

      {/* 巡检漫游模态框 */}
      <TourModal
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
      />

      {/* ESC/POS Hex / Opcode 指令流模态框 */}
      <EscposHexModal
        isOpen={isHexOpen}
        onClose={() => setIsHexOpen(false)}
        activeCopy={activeCopy}
        settings={settings}
        onShowToast={showToast}
      />

      {/* 另存美学预设模态框 */}
      <SavePresetModal
        isOpen={isSavePresetOpen}
        onClose={() => setIsSavePresetOpen(false)}
        onSave={handleSavePreset}
      />

      {/* 7套小票模板全景展台 (Stitch) */}
      <AnimatePresence>
        <ShowcaseModal
          isOpen={isShowcaseOpen}
          onClose={() => setIsShowcaseOpen(false)}
          suites={suites}
          activeSuiteId={activeSuiteId}
          onSelectSuite={handleSelectSuite}
          presets={presets}
          onSelectPreset={handleSelectPreset}
        />
      </AnimatePresence>
    </div>
  );
}
