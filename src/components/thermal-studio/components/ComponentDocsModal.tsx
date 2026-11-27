import React, { useState, useMemo } from 'react';
import { printerAudio } from '../utils/audio';

export interface ComponentDocItem {
  id: string;
  name: string;
  category: 'layout' | 'inspector' | 'modals' | 'micro_ui' | 'engine';
  filePath: string;
  description: string;
  purpose: string;
  props: Array<{
    name: string;
    type: string;
    required: boolean;
    description: string;
  }>;
  hardwareMapping?: string;
  hotkeys?: string[];
  keyFeatures: string[];
  sampleUsage: string;
}

export const COMPONENT_CATALOG: ComponentDocItem[] = [
  // 1. Layout & Architecture Components
  {
    id: 'header',
    name: 'Header',
    category: 'layout',
    filePath: 'src/components/Header.tsx',
    description: '顶部极简工坊主控制台，提供全局纸宽切换、渲染视图模式、Dock布局切换与模态框调度中枢。',
    purpose: '作为 Thermal Studio 全局顶级导航，承载 80mm/58mm 规格切换、Layout/Raster/Hex 视图切换、套系信息展示及所有模态框的集中唤起。',
    props: [
      { name: 'rollWidth', type: "'58' | '80'", required: true, description: '当前热敏纸幅宽 (80mm 对应 576 dots，58mm 对应 384 dots)' },
      { name: 'setRollWidth', type: "(w: '58' | '80') => void", required: true, description: '更新幅宽回调，自动重新计算打印视口网格与边距' },
      { name: 'renderMode', type: "RenderMode", required: true, description: '视图模式: fancy(版式视觉) | standard_text(点阵光栅) | hex' },
      { name: 'setRenderMode', type: "(m: RenderMode) => void", required: true, description: '切换中央视口的着色光栅算法与点阵模拟度' },
      { name: 'fontType', type: "FontType", required: true, description: '全局基准字体: mono(等宽点阵) | hei(黑体) | serif(衬线体)' },
      { name: 'setFontType', type: "(f: FontType) => void", required: true, description: '设置全局字符族' },
      { name: 'dockPosition', type: "'left' | 'bottom'", required: false, description: '导航 Dock 布局位置: 左侧极简大纲 或 底部浮动弹性 Dock' },
      { name: 'setDockPosition', type: "(pos: 'left' | 'bottom') => void", required: false, description: '切换 Dock 位置回调' },
      { name: 'activeSuite', type: "TemplateSuite", required: false, description: '当前激活的 7 套全案套系数据对象' },
      { name: 'onOpenPrint', type: "() => void", required: true, description: '唤起 203 DPI 实物硬件打样输出模态框' },
      { name: 'onOpenTour', type: "() => void", required: true, description: '唤起 5 步小票结构与标定母版向导' },
      { name: 'onOpenHex', type: "() => void", required: true, description: '唤起 ESC/POS 十六进制汇编指令调试器' },
      { name: 'onOpenShowcase', type: "() => void", required: false, description: '唤起 7 套小票模板全景展台 (Stitch)' },
      { name: 'onOpenDocs', type: "() => void", required: false, description: '唤起系统组件全景说明手册 (本手册)' },
    ],
    hardwareMapping: 'GS W (纸宽有效打印区域设置), ESC @ (硬件重置触发)',
    keyFeatures: [
      '203 DPI 硬件物理参数瞬时联动',
      '版式 (Layout) 与点阵光栅 (Raster) 无缝双模切换',
      '历史版本回退：全局 Ctrl+Z 撤销与 Ctrl+Y 重做栈 (最高 30 步)',
      '声音反馈：每次操作触发精密合成器点击音 (Web Audio API)',
      '模态总控中心：打样、指令流、7套展台、架构说明统一管理',
    ],
    sampleUsage: `<Header
  rollWidth={settings.rollWidth}
  setRollWidth={setRollWidth}
  renderMode={settings.renderMode}
  setRenderMode={setRenderMode}
  fontType={settings.fontType}
  setFontType={setFontType}
  dockPosition={dockPosition}
  setDockPosition={setDockPosition}
  activeSuite={activeSuite}
  canUndo={canUndo}
  canRedo={canRedo}
  onUndo={handleUndo}
  onRedo={handleRedo}
  onOpenPrint={() => setIsPrintOpen(true)}
  onOpenTour={() => setIsTourOpen(true)}
  onOpenHex={() => setIsHexOpen(true)}
  onOpenShowcase={() => setIsShowcaseOpen(true)}
  onOpenDocs={() => setIsDocsOpen(true)}
/>`,
  },
  {
    id: 'receipt-viewport',
    name: 'ReceiptViewport',
    category: 'layout',
    filePath: 'src/components/ReceiptViewport.tsx',
    description: '核心中央工坊物理打样视口，以 203 DPI 精确仿真 80mm/58mm 热敏纸材质、齿孔撕纸边缘与真实排版。',
    purpose: '所见即所得 (WYSIWYG) 渲染热敏小票。具备节点点选高亮、缩放 (70%~150%)、撕纸齿孔仿真、图片导出 (PNG/SVG)、纯文本导出、工程测算 (耗材长度/耗时/着墨率) 与可拖拽对齐参考线。',
    props: [
      { name: 'copies', type: 'ReceiptCopy[]', required: false, description: '当前套系的所有经营联别列表' },
      { name: 'activeCopy', type: 'ReceiptCopy', required: true, description: '当前处于编辑态的联别数据 (含节点树与容器网格)' },
      { name: 'activeContainerId', type: 'string', required: false, description: '当前选中的一级结构网格容器 ID' },
      { name: 'onSelectContainer', type: '(id: string) => void', required: false, description: '选中一级容器回调' },
      { name: 'selectedNodeId', type: 'string', required: true, description: '当前选中的排版节点 ID' },
      { name: 'onSelectNode', type: '(id: string) => void', required: true, description: '选中节点回调，联动右侧 Inspector 展开' },
      { name: 'onSelectCopy', type: '(id: string) => void', required: false, description: '快速在联别标签间穿透切换' },
      { name: 'onMoveNode', type: "(id: string, dir: 'up' | 'down') => void", required: false, description: '节点上下移动重排' },
      { name: 'onDuplicateNode', type: '(id: string) => void', required: false, description: '一键克隆节点' },
      { name: 'settings', type: 'MechanicalSettings', required: true, description: '物理阻尼设置 (纸宽、缩放比、行距、字号、留白)' },
      { name: 'setSettings', type: 'Dispatch<SetStateAction<MechanicalSettings>>', required: true, description: '更新物理阻尼设置' },
    ],
    hardwareMapping: '1D 57 (打印区域宽度), 1B 33 (行间距), 1D 42 (反白 GS B), 1B 45 (粗体 ESC E)',
    keyFeatures: [
      '203 DPI 点阵微光栅模拟与真实热敏纸微纤维质感',
      '工程指标实时测算：物理耗材长度 (mm)、出纸时间预估 (s)、全票黑白点阵着墨覆盖率 (%)',
      '可拖拽水平参考辅助线 (Draggable Guidelines)，点击刻度尺即刻添加，支持微距拖拽与双击删除',
      '节点浮动快捷动作条：上移、下移、克隆副本、粗体强化、反白切换、删除',
      '锯齿形撕纸刀口 (Sawtooth perforation) 与 3D 卷纸物理景深阴影',
      '支持 70% ~ 150% 平滑缩放与 1:1 物理尺寸重置',
    ],
    sampleUsage: `<ReceiptViewport
  copies={copies}
  activeCopy={activeCopy}
  activeContainerId={activeContainerId}
  onSelectContainer={handleSelectContainer}
  selectedNodeId={selectedNodeId}
  onSelectNode={handleSelectNode}
  onSelectCopy={handleSelectCopy}
  settings={settings}
  setSettings={setSettings}
/>`,
  },
  {
    id: 'left-studio-nav',
    name: 'LeftStudioNav',
    category: 'layout',
    filePath: 'src/components/LeftStudioNav.tsx',
    description: '左侧极简主义大纲导航与构件物料库 (Palette)，支持树状大纲浏览、联别切换、构件注入与符号集。',
    purpose: '管理小票层级骨架：双 Tab 设计（DOM Tree 节点树 / Palette 构件库）。提供热敏专用 GB18030 字符集（✦ ❖ ✂ ⚡ ☎）一键注入。',
    props: [
      { name: 'containers', type: 'ReceiptContainer[]', required: true, description: '当前联别的容器列表 (HEAD, META, BODY, CALC, FOOT)' },
      { name: 'nodes', type: 'ReceiptNode[]', required: true, description: '当前联别的全部排版节点' },
      { name: 'copies', type: 'ReceiptCopy[]', required: true, description: '全部可用经营联别' },
      { name: 'activeCopy', type: 'ReceiptCopy', required: true, description: '当前处于激活态的联别' },
      { name: 'activeCopyId', type: 'string', required: true, description: '当前激活联别的唯一标识' },
      { name: 'onSelectCopy', type: '(id: string) => void', required: true, description: '切换经营联别' },
      { name: 'activeContainerId', type: 'string', required: true, description: '当前选中容器 ID' },
      { name: 'onSelectContainer', type: '(id: string) => void', required: true, description: '选中容器' },
      { name: 'activeNodeId', type: 'string', required: true, description: '当前选中节点 ID' },
      { name: 'onSelectNode', type: '(id: string) => void', required: true, description: '选中节点' },
      { name: 'onToggleInvert', type: '(id: string) => void', required: false, description: '快捷切换节点反白状态 (GS B)' },
      { name: 'onInsertNode', type: '(node: ReceiptNode, targetContainerId: string) => void', required: false, description: '从物料库向小票注入新构件' },
      { name: 'onRemoveNode', type: '(id: string) => void', required: false, description: '从当前联别移出指定构件' },
      { name: 'onShowToast', type: '(msg: string) => void', required: false, description: '气泡提示回调' },
    ],
    hardwareMapping: '反映逻辑节点树结构，对应 ESC/POS 连续输出指令流中的各个代码块 (Offset +0B, +16B...)',
    keyFeatures: [
      '直观的容器折叠/展开，一级网格 (HEAD/META/BODY/CALC/FOOT) 一目了然',
      '物料库分类检索 (品牌头标、业务属性、商品明细、财务结算、权益副券、防伪二维码)',
      '一键注入常用热敏符号到剪贴板与当前节点',
      '节点反白 GS B 快捷切换图标与状态标识',
    ],
    sampleUsage: `<LeftStudioNav
  containers={activeCopy.containers || []}
  nodes={activeCopy.nodes}
  copies={copies}
  activeCopy={activeCopy}
  activeCopyId={activeCopyId}
  onSelectCopy={handleSelectCopy}
  activeContainerId={activeContainerId}
  onSelectContainer={handleSelectContainer}
  activeNodeId={selectedNodeId}
  onSelectNode={handleSelectNode}
  onToggleInvert={handleToggleNodeInvert}
  onInsertNode={handleInsertNode}
  onRemoveNode={handleRemoveNode}
  onShowToast={showToast}
/>`,
  },
  {
    id: 'left-vertical-dock',
    name: 'LeftVerticalDock',
    category: 'layout',
    filePath: 'src/components/LeftVerticalDock.tsx',
    description: '专业竖向侧边栏 Dock，集成 Motion 弹性放大物理动画、4 大标签抽屉 (联别/预设/要素/字库)。',
    purpose: '提供类似 macOS / Framer 的高品质弹性悬停动画交互，可无缝替代标准左侧导航，承载完整的联别切换与美学调校。',
    props: [
      { name: 'activeTab', type: "'copies' | 'presets' | 'elements' | 'fonts'", required: true, description: '当前处于激活态的抽屉面板' },
      { name: 'setActiveTab', type: '(tab: DockTab) => void', required: true, description: '切换 Dock 面板标签' },
      { name: 'isExpanded', type: 'boolean', required: true, description: '是否展开详情抽屉' },
      { name: 'setIsExpanded', type: 'Dispatch<SetStateAction<boolean>>', required: true, description: '切换展开状态' },
      { name: 'copies', type: 'ReceiptCopy[]', required: true, description: '经营联别列表' },
      { name: 'activeCopyId', type: 'string', required: true, description: '当前联别 ID' },
      { name: 'onSelectCopy', type: '(id: string) => void', required: true, description: '切换联别' },
      { name: 'presets', type: 'AestheticPreset[]', required: true, description: '8 大美学预设' },
      { name: 'activePresetId', type: 'string', required: true, description: '当前预设 ID' },
      { name: 'onSelectPreset', type: '(id: string) => void', required: true, description: '应用预设' },
    ],
    keyFeatures: [
      'Framer Motion 弹性物理曲线，鼠标滑过图标平滑非线性放大',
      '集成 8 套美学预设的一键切换与参数瞬时联动',
      '内容要素实时文本编辑与双重加粗 (ESC E) 开关',
      '点阵字库 (JetBrains Mono / Inter / 宋体) 快速对比',
    ],
    sampleUsage: `<LeftVerticalDock
  activeTab={dockTab}
  setActiveTab={setDockTab}
  isExpanded={isDockExpanded}
  setIsExpanded={setIsDockExpanded}
  copies={copies}
  activeCopyId={activeCopyId}
  onSelectCopy={handleSelectCopy}
  presets={presets}
  activePresetId={activePresetId}
  onSelectPreset={handleSelectPreset}
  ...
/>`,
  },
  {
    id: 'bottom-dock',
    name: 'BottomDock & SolidDockFooter',
    category: 'layout',
    filePath: 'src/components/BottomDock.tsx & SolidDockFooter.tsx',
    description: '底部水平悬浮弹性 Dock 栏，支持屏幕底部居中悬浮与轻量抽屉弹出。',
    purpose: '为喜欢横向工作区或宽屏显示器用户提供另一种极简无干扰的工作流，通过底部 Dock 快速切换联别、预设、字号与版式。',
    props: [
      { name: 'items', type: 'DockItemData[]', required: true, description: 'Dock 图标项列表 (ID、标题、副标题、图标、点击事件)' },
      { name: 'activeId', type: 'string | null', required: true, description: '当前处于激活态的 Dock 项' },
      { name: 'isOpen', type: 'boolean', required: true, description: '是否展开底部抽屉' },
    ],
    keyFeatures: [
      '非线性物理弹簧：使用 useSpring 模拟质量块运动',
      '紧凑布局，最大化中央打样视口的高度视野',
      '轻量气泡标签 (Tooltip)，悬停即知硬件功能',
    ],
    sampleUsage: `<BottomDockBar
  items={dockItems}
  activeId={activeDockTab}
  isOpen={isDrawerOpen}
/>`,
  },
  {
    id: 'right-studio-inspector',
    name: 'RightStudioInspector',
    category: 'inspector',
    filePath: 'src/components/RightStudioInspector.tsx',
    description: '右侧工程级数控属性检视器，拥有 4 大专业检视分区：版式与字符、容器与布局、条码与图元、硬件与指令。',
    purpose: '针对当前选中的节点与容器，提供全维度的物理属性调节：字号、粗细、行距、字符内边距、缩进、着墨浓度、布局方向、对齐方式、虚线引线、GS B 反白、ESC E 加粗、ESC M 字库切换。',
    props: [
      { name: 'node', type: 'ReceiptNode | undefined', required: false, description: '当前处于选中态的排版节点' },
      { name: 'onUpdateNode', type: '(updated: Partial<ReceiptNode>) => void', required: true, description: '实时写回节点属性变更' },
      { name: 'container', type: 'ReceiptContainer | undefined', required: false, description: '当前节点所属的一级网格容器' },
      { name: 'onUpdateContainer', type: '(updated: Partial<ReceiptContainer>) => void', required: false, description: '写回容器属性变更' },
      { name: 'onDeleteNode', type: '(id: string) => void', required: false, description: '删除当前节点' },
      { name: 'settings', type: 'MechanicalSettings', required: true, description: '全局物理机械参数' },
      { name: 'setSettings', type: 'Dispatch<SetStateAction<MechanicalSettings>>', required: true, description: '更新全局机械参数' },
      { name: 'presets', type: 'AestheticPreset[]', required: false, description: '美学预设列表' },
      { name: 'onSelectPreset', type: '(id: string) => void', required: false, description: '应用预设' },
      { name: 'onResetDefaults', type: '() => void', required: false, description: '重置为出厂基准' },
      { name: 'onShowToast', type: '(msg: string) => void', required: false, description: '气泡通知' },
    ],
    hardwareMapping: '涵盖 ESC/POS 全部核心操作码：ESC @, ESC 3, ESC a, GS B, ESC E, ESC G, ESC -, ESC M, GS !, GS k, GS ( k',
    keyFeatures: [
      '4 大分区 Tab：版式字符、容器布局、条码图元、硬件指令',
      '字符内边距 (Padding T/B/X) 与缩进 (Indent) 微距滑动条',
      '纵横比等比缩放锁定开关 (Aspect Ratio Lock)',
      '虚线引线 (Leader Dots) 与两端对齐 (Space Between) 自动填充',
      '实时反显 ESC/POS 硬件指令对应字节 Hex (如 1D 42 01, 1B 45 01)',
    ],
    sampleUsage: `<RightStudioInspector
  node={selectedNode}
  onUpdateNode={handleUpdateNode}
  container={activeContainer}
  onUpdateContainer={handleUpdateContainer}
  onDeleteNode={handleRemoveNode}
  settings={settings}
  setSettings={setSettings}
  presets={presets}
  onSelectPreset={handleSelectPreset}
  onResetDefaults={handleResetPreset}
  onShowToast={showToast}
/>`,
  },
  {
    id: 'template-master-entry',
    name: 'TemplateMasterEntry',
    category: 'layout',
    filePath: 'src/components/TemplateMasterEntry.tsx',
    description: '穿透模板主入口总控枢纽，实现 7 套餐饮/零售全案小票的一键穿透切换与 Stitch 设计令牌映射。',
    purpose: '连接顶层设计套系与底层联别/节点树。切换套系后，系统自动穿透重载其专属经营联别、网格容器、默认字库与行间距。',
    props: [
      { name: 'suites', type: 'TemplateSuite[]', required: true, description: '7 套全景模板套系数据源' },
      { name: 'activeSuite', type: 'TemplateSuite', required: true, description: '当前处于激活态的套系' },
      { name: 'onSelectSuite', type: '(id: string) => void', required: true, description: '穿透切换套系回调' },
      { name: 'onOpenShowcaseModal', type: '() => void', required: true, description: '打开 7 套小票模板全景展台' },
    ],
    keyFeatures: [
      '穿透式数据级联：一键切换套系 ➔ 联动重载经营联别 ➔ 网格容器 ➔ 节点树',
      'Stitch 视觉令牌展示：显示当前套系的字体族、行距与表格缩放因子',
      '内置下拉快捷切换单与直达全案展台的大入口',
    ],
    sampleUsage: `<TemplateMasterEntry
  suites={suites}
  activeSuite={activeSuite}
  onSelectSuite={handleSelectSuite}
  onOpenShowcaseModal={() => setIsShowcaseOpen(true)}
/>`,
  },

  // 2. Modals & Hardware Emulators
  {
    id: 'print-modal',
    name: 'PrintModal',
    category: 'modals',
    filePath: 'src/components/PrintModal.tsx',
    description: '203 DPI 实物硬件打样输出仿真模态框，包含出纸口物理外壳、步进电机发声走纸与半切刀动画。',
    purpose: '验证当前小票在物理热敏打印机上的真实表现。可一键生成并下载 ESC/POS 二进制文件 (.bin)，或调用系统浏览器打印对话框。',
    props: [
      { name: 'isOpen', type: 'boolean', required: true, description: '模态框是否可见' },
      { name: 'onClose', type: '() => void', required: true, description: '关闭模态框' },
      { name: 'activeCopy', type: 'ReceiptCopy', required: true, description: '当前打印联别对象' },
      { name: 'settings', type: 'MechanicalSettings', required: true, description: '物理阻尼设置' },
    ],
    hardwareMapping: 'GS V 66 n (带走纸半切刀操作码), 1D 56 42, 物理电机 2.0s 发声模拟',
    keyFeatures: [
      '拟真金属出纸口：微型发光二极管状态指示灯 (走纸黄灯/切刀红灯/就绪绿灯)',
      '声效同步：Web Audio API 真实步进电机马达步进声与切刀断裂咔嚓声',
      '锯齿刀痕撕纸边界动态计算与打样进度展示',
      '直接下载 .bin 固件级打印数据包，支持烧录或串口直发',
    ],
    sampleUsage: `<PrintModal
  isOpen={isPrintOpen}
  onClose={() => setIsPrintOpen(false)}
  activeCopy={activeCopy}
  settings={settings}
/>`,
  },
  {
    id: 'escpos-hex-modal',
    name: 'EscposHexModal',
    category: 'modals',
    filePath: 'src/components/EscposHexModal.tsx',
    description: 'ESC/POS 指令流调试器 (Hex / Opcode Inspector)，逐块解析展示硬件控制字节与反汇编注释。',
    purpose: '供固件工程师、POS系统架构师核对底层输出。展示 Offset 偏移量、原始 Hex 字节流、以及自然语言反编译说明。',
    props: [
      { name: 'isOpen', type: 'boolean', required: true, description: '模态框是否可见' },
      { name: 'onClose', type: '() => void', required: true, description: '关闭模态框' },
      { name: 'activeCopy', type: 'ReceiptCopy', required: true, description: '当前联别' },
      { name: 'settings', type: 'MechanicalSettings', required: true, description: '机械设置' },
      { name: 'onShowToast', type: '(msg: string) => void', required: true, description: '复制成功气泡' },
    ],
    hardwareMapping: '完整的 ESC/POS 硬件协议栈字节映射与 GB18030 字符编码',
    keyFeatures: [
      '深色终端代码配色 (Dark Terminal Aesthetic)，高亮显示操作码与操作数',
      '一键将全部十六进制指令复制到剪贴板，便于串口调试助手 (Serial Assistant) 粘贴测试',
      '支持直接下载 thermal_receipt.bin 二进制镜像文件',
      '逐块反编译解析：明确标注 ESC @、ESC 3、GS W、ESC a、GS B、GS ! 等语义',
    ],
    sampleUsage: `<EscposHexModal
  isOpen={isHexOpen}
  onClose={() => setIsHexOpen(false)}
  activeCopy={activeCopy}
  settings={settings}
  onShowToast={showToast}
/>`,
  },
  {
    id: 'showcase-modal',
    name: 'ShowcaseModal',
    category: 'modals',
    filePath: 'src/components/ShowcaseModal.tsx',
    description: '7 套小票模板全景展台 (Stitch Design Tokens)，平铺展现餐饮与零售全链路真实票据。',
    purpose: '供用户全景横向漫游 7 套专业商业小票方案（黑曜精酿、日料放题、北欧精品手冲、高端私宴等），并支持一键穿透载入工作区。',
    props: [
      { name: 'isOpen', type: 'boolean', required: true, description: '展台模态框是否打开' },
      { name: 'onClose', type: '() => void', required: true, description: '关闭展台' },
      { name: 'suites', type: 'TemplateSuite[]', required: true, description: '全部 7 套全景套系数据' },
      { name: 'activeSuiteId', type: 'string', required: true, description: '当前选中的套系 ID' },
      { name: 'onSelectSuite', type: '(id: string) => void', required: true, description: '选中套系并穿透载入' },
      { name: 'presets', type: 'AestheticPreset[]', required: true, description: '美学预设' },
      { name: 'onSelectPreset', type: '(id: string) => void', required: true, description: '同步应用预设' },
    ],
    keyFeatures: [
      '7 大行业全景：包含堂食桌台、后厨拆单、自提凭证、结账对账等全链路联别',
      '卡片级微缩预览与联别统计徽标',
      '一键全套载入：自动重置工作区节点树、容器网格、字库阻尼与美学预设',
    ],
    sampleUsage: `<ShowcaseModal
  isOpen={isShowcaseOpen}
  onClose={() => setIsShowcaseOpen(false)}
  suites={suites}
  activeSuiteId={activeSuiteId}
  onSelectSuite={handleSelectSuite}
  presets={presets}
  onSelectPreset={handleSelectPreset}
/>`,
  },
  {
    id: 'tour-modal',
    name: 'TourModal',
    category: 'modals',
    filePath: 'src/components/TourModal.tsx',
    description: '5 步小票结构与标定母版向导，帮助新用户掌握热敏票据的拓扑结构与数控流程。',
    purpose: '引导用户理解 7 套联别体系、DOM Tree 数控大纲、203 DPI 硬件光栅、8 大美学预设与物理微调阻尼。',
    props: [
      { name: 'isOpen', type: 'boolean', required: true, description: '向导是否可见' },
      { name: 'onClose', type: '() => void', required: true, description: '关闭向导' },
    ],
    keyFeatures: [
      '分步骤沉浸式卡片，配有清晰的架构标签与操作要点 (Tips)',
      '键盘左右方向键与声音反馈支持',
      '支持从顶部导航条的【标定母版】按钮随时唤起',
    ],
    sampleUsage: `<TourModal isOpen={isTourOpen} onClose={() => setIsTourOpen(false)} />`,
  },
  {
    id: 'save-preset-modal',
    name: 'SavePresetModal',
    category: 'modals',
    filePath: 'src/components/SavePresetModal.tsx',
    description: '另存自定义美学预设模态框，将当前的排版令牌、字号与边距序列化为预设对象。',
    purpose: '允许用户将精心调校的小票风格保存到本地预设库，便于跨联别与跨套系复用。',
    props: [
      { name: 'isOpen', type: 'boolean', required: true, description: '是否可见' },
      { name: 'onClose', type: '() => void', required: true, description: '关闭' },
      { name: 'onSave', type: '(preset: AestheticPreset) => void', required: true, description: '保存预设回调' },
    ],
    keyFeatures: [
      '输入自定义预设名称、描述与风格标签',
      '自动提取当前工作区的字号、行距、反白模式与对齐方式作为预设令牌',
    ],
    sampleUsage: `<SavePresetModal
  isOpen={isSavePresetOpen}
  onClose={() => setIsSavePresetOpen(false)}
  onSave={handleSavePreset}
/>`,
  },

  // 3. Panels & Fine Control
  {
    id: 'dom-tree-panel',
    name: 'DomTreePanel',
    category: 'inspector',
    filePath: 'src/components/DomTreePanel.tsx',
    description: '数控大纲节点树独立面板，支持节点多选、上下移动重排、快速反白与复制。',
    purpose: '展示小票节点构件的父子从属结构，帮助用户快速定位深层图元。',
    props: [
      { name: 'nodes', type: 'ReceiptNode[]', required: true, description: '节点列表' },
      { name: 'selectedNodeId', type: 'string', required: true, description: '选中节点 ID' },
      { name: 'onSelectNode', type: '(id: string) => void', required: true, description: '选择节点' },
      { name: 'onToggleInvert', type: '(id: string) => void', required: false, description: '切换 GS B 反白' },
      { name: 'onToggleStrike', type: '(id: string) => void', required: false, description: '切换 ESC E 粗体' },
      { name: 'onDeleteNode', type: '(id: string) => void', required: false, description: '删除节点' },
    ],
    keyFeatures: ['构件类型图标直观辨析', '行内快捷操作按钮 (反白、粗体、删除)', '节点点击平滑滚动对齐'],
    sampleUsage: `<DomTreePanel
  nodes={activeCopy.nodes}
  selectedNodeId={selectedNodeId}
  onSelectNode={handleSelectNode}
/>`,
  },
  {
    id: 'mechanical-panel',
    name: 'MechanicalPanel',
    category: 'inspector',
    filePath: 'src/components/MechanicalPanel.tsx',
    description: '工业级物理微调阻尼面板，控制字号阻尼、走纸行距、左右留白、顶部留白与切刀预留。',
    purpose: '提供热敏硬件级别的精密公差调节，确保 80mm/58mm 各种杂牌打印机均能获得居中、无撕字的最佳输出。',
    props: [
      { name: 'settings', type: 'MechanicalSettings', required: true, description: '机械设置' },
      { name: 'setSettings', type: 'Dispatch<SetStateAction<MechanicalSettings>>', required: true, description: '更新机械设置' },
    ],
    hardwareMapping: 'ESC 3 n (行距设置), 1D 57 (页宽), 1D 56 42 n (切刀行数)',
    keyFeatures: ['步进精密微调按钮与实时滑块', '支持出厂预设一键恢复', '单位明确标注 (pt, px, mm, rows)'],
    sampleUsage: `<MechanicalPanel settings={settings} setSettings={setSettings} />`,
  },
  {
    id: 'presets-panel',
    name: 'PresetsPanel',
    category: 'inspector',
    filePath: 'src/components/PresetsPanel.tsx',
    description: '美学预设卡片式面板，罗列 8 大热敏美学流派（包豪斯、居中殿堂、黑金尊享等）。',
    purpose: '一键将专业排版师的美学参数应用到当前小票，快速赋予小票极高的视觉格调。',
    props: [
      { name: 'presets', type: 'AestheticPreset[]', required: true, description: '预设数组' },
      { name: 'activePresetId', type: 'string', required: true, description: '当前预设' },
      { name: 'onSelectPreset', type: '(id: string) => void', required: true, description: '应用预设' },
      { name: 'onSavePreset', type: '() => void', required: true, description: '打开另存对话框' },
      { name: 'onResetDefaults', type: '() => void', required: true, description: '恢复默认' },
    ],
    keyFeatures: ['卡片微缩视觉预览', '排版设计理念标签 (如「居中排版」「反白主标题」)', '支持保存用户自创设计'],
    sampleUsage: `<PresetsPanel presets={presets} activePresetId={activePresetId} onSelectPreset={handleSelectPreset} />`,
  },

  // 4. Micro UI & Physics
  {
    id: 'reactbits-components',
    name: 'ReactBits (Physics & Micro-interactions)',
    category: 'micro_ui',
    filePath: 'src/components/reactbits/*',
    description: '包含 AnimatedShinyText, GlassSlider, MagneticButton, SpotlightCard, WakeSlider 的微交互组件库。',
    purpose: '为北欧极简工坊注入克制而精致的物理交互：磁性吸附吸附按钮、聚光灯反射卡片、流光字效与毛玻璃滑块。',
    props: [
      { name: 'SpotlightCard', type: 'SpotlightCardProps', required: true, description: '随鼠标移动投射柔和径向聚光灯的高光卡片' },
      { name: 'MagneticButton', type: 'MagneticButtonProps', required: true, description: '带物理弹簧回弹的磁性吸引按钮' },
      { name: 'AnimatedShinyText', type: '{ children: ReactNode }', required: true, description: '文字表面扫过的极细金属流光' },
      { name: 'GlassSlider', type: 'GlassSliderProps', required: true, description: '毛玻璃阻尼滑块' },
    ],
    keyFeatures: ['纯 CSS / Motion 驱动，无多余外部重量级运行时', '严格契合 Scandinavian Craft 与 Dieter Rams 设计哲学'],
    sampleUsage: `<SpotlightCard className="p-4 rounded-xl">
  <AnimatedShinyText>Thermal Studio 203 DPI</AnimatedShinyText>
</SpotlightCard>`,
  },

  // 5. Core Engines & Utilities
  {
    id: 'escpos-engine',
    name: 'ESC/POS Bytecode Engine (utils/escposStudio.ts)',
    category: 'engine',
    filePath: 'src/utils/escposStudio.ts',
    description: 'ESC/POS 指令流编译引擎与二进制数据包生成器。',
    purpose: '将 React 虚拟节点树 (ReceiptNode[]) 编译为符合工业标准的 ESC/POS 十六进制字节序列与 .bin 二进制文件。',
    props: [
      { name: 'generateEscPosHex()', type: '(nodes: ReceiptNode[], settings: MechanicalSettings) => EscPosCommandBlock[]', required: true, description: '生成带反编译注释的指令块序列' },
      { name: 'downloadEscPosBinary()', type: '(nodes: ReceiptNode[], settings: MechanicalSettings, filename?: string) => void', required: true, description: '生成 Blob 并触发浏览器下载 .bin 文件' },
    ],
    hardwareMapping: '标准 EPSON ESC/POS 协议规范，兼容芯烨、佳博、爱普生、商米、映美等各大品牌热敏打印机',
    keyFeatures: [
      '精确的对齐码转换 (ESC a 0/1/2)',
      '反白打印 GS B 01 与普通打印 GS B 00 成对开闭',
      '字符倍宽倍高 GS ! 掩码计算 (0x00=1x, 0x11=2x, 0x22=3x)',
      'GB18030 / UTF-8 字符流与走纸半切刀 GS V 42 n 自动组装',
    ],
    sampleUsage: `const blocks = generateEscPosHex(activeCopy.nodes, settings);
downloadEscPosBinary(activeCopy.nodes, settings, 'receipt.bin');`,
  },
  {
    id: 'audio-synthesizer',
    name: 'Hardware Sound Synthesizer (utils/audio.ts)',
    category: 'engine',
    filePath: 'src/utils/audio.ts',
    description: '基于 Web Audio API 的硬件声效物理合成器，无需外部 mp3 音频素材。',
    purpose: '通过正弦波、方波振荡器与白噪声发生器，纯数学合成按键蜂鸣声 (BEEP)、步进电机走纸声 (Motor Tick) 与切刀断裂声 (Cutter Clack)。',
    props: [
      { name: 'printerAudio.playBeep()', type: '(freq?: number, duration?: number) => void', required: true, description: '播放极简短促操作反馈滴声 (880Hz / 40ms)' },
      { name: 'printerAudio.playPrintingSound()', type: '(durationSec?: number) => void', required: true, description: '合成步进电机连续旋转走纸与最后裁刀切断音' },
    ],
    keyFeatures: ['零外部音频资源依赖，秒级即开即用', '根据走纸时长自适应调整马达脉冲串序列'],
    sampleUsage: `printerAudio.playBeep();
printerAudio.playPrintingSound(2.0);`,
  },
];

export const ESCOPOS_OPCODE_TABLE = [
  { opcode: 'ESC @', hex: '1B 40', name: '初始化打印机 (Initialize Printer)', desc: '清除打印缓冲区，将所有模式（对齐、加粗、行距、字库）重置为上电默认值。' },
  { opcode: 'ESC 3 n', hex: '1B 33 [n]', name: '设置行间距 (Set Line Spacing)', desc: '设置换行点数偏移（如 1B 33 20 设置 32 点行距，对应 settings.lineSpacingPx）。' },
  { opcode: 'GS W nL nH', hex: '1D 57 [nL] [nH]', name: '设置可打印区域宽度 (Set Print Area Width)', desc: '80mm 纸卷填入 576 dots (0x0240)，58mm 填入 384 dots (0x0180)。' },
  { opcode: 'ESC a n', hex: '1B 61 [n]', name: '选择对齐方式 (Select Justification)', desc: 'n=00 左对齐 (Left), n=01 居中对齐 (Center), n=02 右对齐 (Right)。' },
  { opcode: 'GS B n', hex: '1D 42 [n]', name: '开启/关闭黑白反显打印 (Turn White/Black Invert Print)', desc: 'n=01 开启黑底白字高亮反显横幅，n=00 恢复普通着墨打印。' },
  { opcode: 'ESC E n', hex: '1B 45 [n]', name: '开启/关闭加粗打印 (Turn Emphasized Mode On/Off)', desc: 'n=01 开启热敏头加粗着墨，n=00 关闭加粗。' },
  { opcode: 'ESC G n', hex: '1B 47 [n]', name: '开启/关闭重叠双击加粗 (Turn Double-Strike On/Off)', desc: '热敏头在同一行位置二次曝光着墨，强化黑度。' },
  { opcode: 'ESC - n', hex: '1B 2D [n]', name: '开启/关闭下划线 (Turn Underline Mode On/Off)', desc: 'n=01 开启单细下划线，n=02 开启加粗下划线，n=00 关闭。' },
  { opcode: 'ESC M n', hex: '1B 4D [n]', name: '选择字符字体 (Select Character Font)', desc: 'n=00 选择标准 Font A (12x24 点阵)，n=01 选择压缩 Font B (9x17 点阵)。' },
  { opcode: 'GS ! n', hex: '1D 21 [n]', name: '选择字符倍宽/倍高 (Select Character Scale)', desc: '高4位控制倍宽，低4位控制倍高。00=1x1, 11=2x2, 22=3x3, 01=倍高, 10=倍宽。' },
  { opcode: 'GS k m d', hex: '1D 6B [m]...', name: '打印一维条形码 (Print 1D Barcode)', desc: '支持 CODE128, EAN13, CODE39 等主流物流与结算条码。' },
  { opcode: 'GS ( k', hex: '1D 28 6B ...', name: '打印二维 QR 码 (Print 2D QR Code)', desc: '设置 QR 容错率 (L/M/Q/H) 与模块尺寸并光栅化输出。' },
  { opcode: 'GS V 66 n', hex: '1D 56 42 [n]', name: '进纸并执行局部裁切 (Feed Paper & Partial Cut)', desc: '进纸 n 行（如 settings.cutFeedRows），随后触发半切刀留中间撕点。' },
  { opcode: 'ESC p m t1 t2', hex: '1B 70 00 19 FA', name: '产生钱箱开箱脉冲 (Generate Pulse to Open Cash Drawer)', desc: '向 RJ11 接口发送脉冲信号自动弹开收银钱箱。' },
];

interface ComponentDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ComponentDocsModal: React.FC<ComponentDocsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'architecture' | 'opcodes' | 'sandbox'>('catalog');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedComponentId, setSelectedComponentId] = useState<string>('header');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const selectedItem = useMemo(() => {
    return COMPONENT_CATALOG.find((c) => c.id === selectedComponentId) || COMPONENT_CATALOG[0];
  }, [selectedComponentId]);

  const filteredComponents = useMemo(() => {
    return COMPONENT_CATALOG.filter((comp) => {
      const matchCat = selectedCategory === 'ALL' || comp.category === selectedCategory;
      const matchSearch =
        !searchQuery ||
        comp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        comp.filePath.toLowerCase().includes(searchQuery.toLowerCase()) ||
        comp.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        comp.purpose.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (comp.hardwareMapping && comp.hardwareMapping.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchCat && matchSearch;
    });
  }, [selectedCategory, searchQuery]);

  if (!isOpen) return null;

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(label);
    printerAudio.playBeep();
    setTimeout(() => {
      setCopiedCode(null);
    }, 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-[#E2E2DF] max-w-6xl w-full h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-normal font-sans">
        
        {/* Header Bar */}
        <div className="px-5 py-3.5 border-b border-[#E2E2DF] flex items-center justify-between bg-[#FCFCFB]/90 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#18181B] text-white flex items-center justify-center tabular-nums font-bold text-sm shadow-xs">
              TS
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-[#111827] text-sm sm:text-base">
                  Thermal Studio 全景组件架构手册与工程设计说明
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#dfe9dc] text-[#1f4230] border border-[#a3c79a] tabular-nums font-bold">
                  v3.4 Production Ready
                </span>
              </div>
              <p className="text-[#8A9096] text-xs tabular-nums mt-0.5">
                Minimalist 203 DPI ESC/POS Typographer IDE · 全套组件角色、Props 协议、指令映射与交互全解
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                onClose();
              }}
              className="w-8 h-8 rounded-full bg-[#E2E2DF]/70 hover:bg-[#D3D1CB] text-[#71767B] flex items-center justify-center transition-colors cursor-pointer"
              title="关闭说明手册"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        {/* Top Navigation Tabs */}
        <div className="px-5 py-2.5 bg-white border-b border-[#E2E2DF] flex items-center justify-between flex-wrap gap-2 flex-shrink-0">
          <div className="flex items-center space-x-1.5 p-1 bg-[#F4F2EC] rounded-xl text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setActiveTab('catalog');
              }}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'catalog'
                  ? 'bg-white text-[#111827] font-semibold shadow-xs'
                  : 'text-[#71767B] hover:text-[#111827]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">view_quilt</span>
              <span>组件索引与 Props API ({COMPONENT_CATALOG.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setActiveTab('architecture');
              }}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'architecture'
                  ? 'bg-white text-[#111827] font-semibold shadow-xs'
                  : 'text-[#71767B] hover:text-[#111827]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">account_tree</span>
              <span>系统架构与数据拓扑</span>
            </button>

            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setActiveTab('opcodes');
              }}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'opcodes'
                  ? 'bg-white text-[#111827] font-semibold shadow-xs'
                  : 'text-[#71767B] hover:text-[#111827]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">terminal</span>
              <span>ESC/POS 硬件指令映射表</span>
            </button>

            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setActiveTab('sandbox');
              }}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'sandbox'
                  ? 'bg-white text-[#111827] font-semibold shadow-xs'
                  : 'text-[#71767B] hover:text-[#111827]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">code</span>
              <span>代码规范与沙盒指引</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const fullText = JSON.stringify(COMPONENT_CATALOG, null, 2);
                copyToClipboard(fullText, 'catalog_json');
              }}
              className="px-3 py-1.5 rounded-lg border border-[#E2E2DF] hover:bg-[#FCFCFB] text-xs tabular-nums text-[#5A5854] transition flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">content_copy</span>
              <span>{copiedCode === 'catalog_json' ? '已复制 JSON 文档' : '导出组件 Schema'}</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-hidden flex flex-col">
          {/* TAB 1: 组件索引与 PROPS API */}
          {activeTab === 'catalog' && (
            <div className="flex-1 flex overflow-hidden">
              {/* Left Sub-sidebar: Component List & Search */}
              <div className="w-80 border-r border-[#E2E2DF] bg-[#fcfcfb] flex flex-col overflow-hidden">
                {/* Search & Category Filter */}
                <div className="p-3 border-b border-[#E2E2DF] space-y-2">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="搜索组件名、Props 或路径..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#E2E2DF] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#37352F]"
                    />
                    <span className="material-symbols-outlined text-[16px] text-[#A8A6A1] absolute left-2.5 top-2">
                      search
                    </span>
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-2 text-[#A8A6A1] hover:text-[#71767B] text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="flex gap-1 overflow-x-auto pb-1 text-[11px] tabular-nums">
                    {[
                      { id: 'ALL', label: '全部' },
                      { id: 'layout', label: '布局' },
                      { id: 'inspector', label: '检视器' },
                      { id: 'modals', label: '模态/硬件' },
                      { id: 'micro_ui', label: '微交互' },
                      { id: 'engine', label: '核心引擎' },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-2 py-0.5 rounded-md whitespace-nowrap transition cursor-pointer ${
                          selectedCategory === cat.id
                            ? 'bg-[#111827] text-white font-medium'
                            : 'bg-[#E2E2DF]/70 text-[#71767B] hover:bg-[#E2E2DF]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* List Items */}
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {filteredComponents.map((comp) => {
                    const isSelected = comp.id === selectedComponentId;
                    return (
                      <div
                        key={comp.id}
                        onClick={() => {
                          printerAudio.playBeep();
                          setSelectedComponentId(comp.id);
                        }}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer transition ${
                          isSelected
                            ? 'bg-white border-[#37352F] shadow-xs ring-1 ring-[#37352F]/10'
                            : 'bg-white/60 border-[#E2E2DF]/80 hover:bg-white hover:border-[#D3D1CB]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-[#111827]">{comp.name}</span>
                          <span className="text-[9px] tabular-nums px-1.5 py-0.5 rounded bg-[#F6F6F4] text-[#71767B] uppercase">
                            {comp.category}
                          </span>
                        </div>
                        <div className="text-[10px] tabular-nums text-[#A8A6A1] truncate mt-0.5">
                          {comp.filePath}
                        </div>
                        <div className="text-[11px] text-[#71767B] line-clamp-1 mt-1">
                          {comp.description}
                        </div>
                      </div>
                    );
                  })}
                  {filteredComponents.length === 0 && (
                    <div className="p-8 text-center text-xs text-[#A8A6A1]">
                      未找到匹配组件
                    </div>
                  )}
                </div>
              </div>

              {/* Right Detail Pane */}
              <div className="flex-1 overflow-y-auto p-6 bg-white space-y-6">
                {/* Component Title & Badges */}
                <div className="border-b border-[#F6F6F4] pb-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl font-extrabold text-[#111827] tracking-tight">
                          {selectedItem.name}
                        </h2>
                        <span className="px-2 py-0.5 rounded-md bg-[#F6F6F4] text-[#37352F] tabular-nums text-xs font-semibold">
                          {selectedItem.category.toUpperCase()}
                        </span>
                        {selectedItem.hardwareMapping && (
                          <span className="px-2 py-0.5 rounded-md bg-[#fdf6e3] text-[#6b3900] border border-[#ecd9a8] tabular-nums text-xs">
                            硬件映射: {selectedItem.hardwareMapping}
                          </span>
                        )}
                      </div>
                      <p className="text-xs tabular-nums text-[#8A9096] mt-1">
                        源码路径: <code className="text-[#37352F] font-bold">{selectedItem.filePath}</code>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => copyToClipboard(selectedItem.sampleUsage, 'usage')}
                      className="px-3 py-1.5 rounded-lg bg-[#111827] hover:bg-black text-white text-xs tabular-nums transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <span className="material-symbols-outlined text-[15px]">content_copy</span>
                      <span>{copiedCode === 'usage' ? '已复制示例代码' : '复制代码示例'}</span>
                    </button>
                  </div>

                  <p className="text-sm text-[#5A5854] mt-3 leading-relaxed">
                    {selectedItem.purpose}
                  </p>
                </div>

                {/* Key Features */}
                <div>
                  <h4 className="text-xs font-bold text-[#111827] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#2b593f]">verified</span>
                    <span>核心工程特性与职责 (Core Responsibilities)</span>
                  </h4>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                    {selectedItem.keyFeatures.map((feat, idx) => (
                      <li key={idx} className="p-2.5 rounded-lg bg-[#FCFCFB] border border-[#F6F6F4] flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#5A5854] mt-1.5 shrink-0"></span>
                        <span className="text-[#5A5854] leading-snug">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Props Interface Table */}
                <div>
                  <h4 className="text-xs font-bold text-[#111827] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#1a4d88]">tune</span>
                    <span>Props 协议接口说明 (Interface Specification)</span>
                  </h4>
                  <div className="border border-[#E2E2DF] rounded-xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F8F7F4] border-b border-[#E2E2DF] text-[#5A5854] tabular-nums text-[11px]">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">属性名 (Prop)</th>
                          <th className="py-2.5 px-3 font-semibold">类型 (TypeScript Type)</th>
                          <th className="py-2.5 px-3 font-semibold w-16">必填</th>
                          <th className="py-2.5 px-3 font-semibold">功能与工程说明</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F6F6F4] tabular-nums text-[11px]">
                        {selectedItem.props.map((p, idx) => (
                          <tr key={idx} className="hover:bg-[#FCFCFB]/80 transition-colors">
                            <td className="py-2 px-3 font-bold text-[#111827]">{p.name}</td>
                            <td className="py-2 px-3 text-[#244c35] break-all">{p.type}</td>
                            <td className="py-2 px-3">
                              {p.required ? (
                                <span className="text-[#a01616] font-bold">YES</span>
                              ) : (
                                <span className="text-[#A8A6A1]">opt</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-[#71767B] font-sans text-xs">{p.description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Sample Usage */}
                <div>
                  <h4 className="text-xs font-bold text-[#111827] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#3f4a5b]">code_blocks</span>
                    <span>组件调用示例 (Usage Snippet)</span>
                  </h4>
                  <div className="p-3 bg-[#111827] rounded-xl tabular-nums text-xs text-[#E2E2DF] overflow-x-auto border border-[#37352F]">
                    <pre>{selectedItem.sampleUsage}</pre>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 系统架构与数据拓扑 */}
          {activeTab === 'architecture' && (
            <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-[#FCFCFB]/50">
              <div className="max-w-4xl mx-auto space-y-6">
                
                {/* 203 DPI Engine */}
                <div className="bg-white p-5 rounded-2xl border border-[#E2E2DF] shadow-xs space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[24px] text-[#2b593f]">grid_on</span>
                    <h3 className="font-bold text-base text-[#111827]">
                      1. 203 DPI (8 dots/mm) 物理点阵光栅仿真体系
                    </h3>
                  </div>
                  <p className="text-xs text-[#71767B] leading-relaxed">
                    Thermal Studio 遵循工业级热敏打印机物理规格：每毫米拥有 8 个热敏打印发热点 (Dots)。
                    在 80mm 标准幅宽纸卷中，有效物理打印区域为 <strong>72mm</strong>，对应 <strong>576 Dots</strong>；
                    在 58mm 便携纸卷中，有效物理打印区域为 <strong>48mm</strong>，对应 <strong>384 Dots</strong>。
                    视口中的所有构件（字号、字符边距、缩进、表格列宽）均以此物理点径为底层基准，确保在真实机具上 100% 还原。
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 tabular-nums text-xs">
                    <div className="p-3 bg-[#FCFCFB] rounded-xl border border-[#E2E2DF]">
                      <div className="font-bold text-[#37352F]">80mm 标准纸卷 (POS 旗舰)</div>
                      <div className="text-[#8A9096] mt-1">总点数: 576 DOTS · 幅宽: 72mm 打印带</div>
                      <div className="text-[#8A9096]">Font A (12x24): 每行 48 字符</div>
                      <div className="text-[#8A9096]">Font B (9x17): 每行 64 字符</div>
                    </div>
                    <div className="p-3 bg-[#FCFCFB] rounded-xl border border-[#E2E2DF]">
                      <div className="font-bold text-[#37352F]">58mm 便携外卖纸卷 (Pocket)</div>
                      <div className="text-[#8A9096] mt-1">总点数: 384 DOTS · 幅宽: 48mm 打印带</div>
                      <div className="text-[#8A9096]">Font A (12x24): 每行 32 字符</div>
                      <div className="text-[#8A9096]">Font B (9x17): 每行 42 字符</div>
                    </div>
                  </div>
                </div>

                {/* 4-Tier Hierarchy */}
                <div className="bg-white p-5 rounded-2xl border border-[#E2E2DF] shadow-xs space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[24px] text-[#a85b00]">schema</span>
                    <h3 className="font-bold text-base text-[#111827]">
                      2. 四层数控拓扑架构 (4-Tier Hierarchy)
                    </h3>
                  </div>
                  <p className="text-xs text-[#71767B] leading-relaxed">
                    系统采用严谨的父子树拓扑结构，消除了硬编码样式的混乱，实现企业级多业务场景的解耦与重组：
                  </p>
                  
                  <div className="space-y-2 tabular-nums text-xs">
                    <div className="p-3 bg-[#fdf6e3]/70 border border-[#ecd9a8] rounded-xl">
                      <div className="flex items-center gap-2 font-bold text-[#5e3200]">
                        <span className="w-5 h-5 rounded-full bg-[#a85b00] text-white flex items-center justify-center text-[11px]">1</span>
                        <span>Level 1: 全案套系 (TemplateSuite · 7大套系)</span>
                      </div>
                      <p className="font-sans text-xs text-[#6b3900]/80 mt-1 pl-7">
                        定义整套品牌视觉语言 (Stitch Design Tokens)、默认点阵字库、行高基线与表格比例因子。
                      </p>
                    </div>

                    <div className="p-3 bg-[#eef3fa]/70 border border-[#c9d8ec] rounded-xl">
                      <div className="flex items-center gap-2 font-bold text-[#0e2847]">
                        <span className="w-5 h-5 rounded-full bg-[#1a4d88] text-white flex items-center justify-center text-[11px]">2</span>
                        <span>Level 2: 经营联别体系 (ReceiptCopy · 7大经营联别)</span>
                      </div>
                      <p className="font-sans text-xs text-[#113258]/80 mt-1 pl-7">
                        映射商业业务链路：堂食桌台联、顾客自提联、外卖专送联、档口拆单联、传菜复核总联、交接班对账联与硬件自检诊断联。
                      </p>
                    </div>

                    <div className="p-3 bg-[#eef3fa]/70 border border-[#c9d8ec] rounded-xl">
                      <div className="flex items-center gap-2 font-bold text-[#1c232b]">
                        <span className="w-5 h-5 rounded-full bg-[#3f4a5b] text-white flex items-center justify-center text-[11px]">3</span>
                        <span>Level 3: 一级结构网格容器 (ReceiptContainer · 5大功能区)</span>
                      </div>
                      <p className="font-sans text-xs text-[#232b35]/80 mt-1 pl-7">
                        HEAD(门店招与品牌), META(桌号与单据识别), BODY(商品明细矩阵), CALC(小计折扣与财务结算), FOOT(防伪验真与二维码)。
                      </p>
                    </div>

                    <div className="p-3 bg-[#edf3ec]/70 border border-[#c4dcbc] rounded-xl">
                      <div className="flex items-center gap-2 font-bold text-[#16301f]">
                        <span className="w-5 h-5 rounded-full bg-[#2b593f] text-white flex items-center justify-center text-[11px]">4</span>
                        <span>Level 4: 二级排版原子图元 (ReceiptNode · 原子节点)</span>
                      </div>
                      <p className="font-sans text-xs text-[#1a3b29]/80 mt-1 pl-7">
                        文本块、反白横幅 (GS B)、双打加粗 (ESC E)、1D条形码、2D二维码、分割虚线、财务汇总行、虚线引线 (Leader Dots)。
                      </p>
                    </div>
                  </div>
                </div>

                {/* Scandinavian Craft Aesthetic */}
                <div className="bg-white p-5 rounded-2xl border border-[#E2E2DF] shadow-xs space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[24px] text-[#1a4d88]">palette</span>
                    <h3 className="font-bold text-base text-[#111827]">
                      3. 北欧极简工业美学 (Scandinavian Craft & Dieter Rams)
                    </h3>
                  </div>
                  <p className="text-xs text-[#71767B] leading-relaxed">
                    界面摒弃多余的霓虹炫光与廉价圆角胶囊 (Zero-pill discipline)，严格执行迪特·拉姆斯「少，但更好」(Less, but better) 的原则：
                    采用精密温暖的灰白底色 (#fcfcfb, #F5F4EE)、1px 亚麻微边框 (#E5E2D9)、JetBrains Mono 等宽工坊字体、
                    以及模拟真实步进电机发声与齿孔物理边缘。
                  </p>
                </div>

              </div>
            </div>
          )}

          {/* TAB 3: ESC/POS 硬件指令映射表 */}
          {activeTab === 'opcodes' && (
            <div className="flex-1 overflow-y-auto p-6 bg-[#FCFCFB]/50">
              <div className="max-w-5xl mx-auto space-y-4">
                <div className="bg-white p-4 rounded-xl border border-[#E2E2DF] flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-[#111827]">
                      工业级 ESC/POS 硬件协议与控制寄存器映射表
                    </h3>
                    <p className="text-xs text-[#8A9096] tabular-nums mt-0.5">
                      标准 EPSON ESC/POS 汇编规范 · 支持串口 (RS232)、USB、网口 (TCP/9100) 与蓝牙 SPP 直驱
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const tableText = ESCOPOS_OPCODE_TABLE.map((o) => `${o.opcode}\t${o.hex}\t${o.name}\t${o.desc}`).join('\n');
                      copyToClipboard(tableText, 'opcodes');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#111827] text-white text-xs tabular-nums hover:bg-black transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <span className="material-symbols-outlined text-[15px]">content_copy</span>
                    <span>{copiedCode === 'opcodes' ? '已复制指令表' : '复制全表文本'}</span>
                  </button>
                </div>

                <div className="bg-white border border-[#E2E2DF] rounded-2xl overflow-hidden shadow-xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8F7F4] border-b border-[#E2E2DF] text-[#37352F] tabular-nums text-[11px]">
                      <tr>
                        <th className="py-3 px-4 font-bold">指令助记符 (Opcode)</th>
                        <th className="py-3 px-4 font-bold">十六进制 (Hex Byte)</th>
                        <th className="py-3 px-4 font-bold">标准命令定义 (Command Name)</th>
                        <th className="py-3 px-4 font-bold">硬件执行行为与语义</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F6F6F4] tabular-nums text-[11px]">
                      {ESCOPOS_OPCODE_TABLE.map((row, idx) => (
                        <tr key={idx} className="hover:bg-[#fdf6e3]/40 transition-colors">
                          <td className="py-2.5 px-4 font-extrabold text-[#174578]">{row.opcode}</td>
                          <td className="py-2.5 px-4 font-bold text-[#8f4d00] bg-[#fdf6e3]/30">{row.hex}</td>
                          <td className="py-2.5 px-4 font-semibold text-[#37352F] font-sans text-xs">{row.name}</td>
                          <td className="py-2.5 px-4 text-[#71767B] font-sans text-xs">{row.desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: 代码规范与沙盒指引 */}
          {activeTab === 'sandbox' && (
            <div className="flex-1 overflow-y-auto p-6 bg-[#FCFCFB]/50">
              <div className="max-w-4xl mx-auto space-y-6">
                <div className="bg-white p-5 rounded-2xl border border-[#E2E2DF] shadow-xs space-y-3">
                  <h3 className="font-bold text-base text-[#111827] flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#3f4a5b]">terminal</span>
                    <span>开发者开发与二次扩展规范 (Developer Guide)</span>
                  </h3>
                  <p className="text-xs text-[#71767B] leading-relaxed">
                    在 Thermal Studio 中新增自研组件或扩展物料库时，请严格遵守以下工程规范：
                  </p>
                  
                  <div className="space-y-3 text-xs">
                    <div className="p-3 bg-[#FCFCFB] rounded-xl border border-[#E2E2DF]">
                      <div className="font-bold text-[#37352F]">1. 数据与视图严格分离</div>
                      <p className="text-[#71767B] mt-1">
                        所有排版数据必须存储在 <code className="tabular-nums bg-white px-1 border border-[#E2E2DF] rounded">ReceiptNode</code> 与 <code className="tabular-nums bg-white px-1 border border-[#E2E2DF] rounded">ReceiptCopy</code> 状态中，不得使用 DOM innerText 存放业务数据。
                      </p>
                    </div>

                    <div className="p-3 bg-[#FCFCFB] rounded-xl border border-[#E2E2DF]">
                      <div className="font-bold text-[#37352F]">2. ESC/POS 操作码对等映射</div>
                      <p className="text-[#71767B] mt-1">
                        在视口中新增的任何视觉开关（如旋转、下划线、双打），必须在 <code className="tabular-nums bg-white px-1 border border-[#E2E2DF] rounded">utils/escposStudio.ts</code> 的 <code className="tabular-nums bg-white px-1 border border-[#E2E2DF] rounded">generateEscPosHex()</code> 中提供对应的硬件十六进制操作码，确保实物打样与屏幕预览 100% 同构。
                      </p>
                    </div>

                    <div className="p-3 bg-[#FCFCFB] rounded-xl border border-[#E2E2DF]">
                      <div className="font-bold text-[#37352F]">3. 声音与微交互必须轻盈</div>
                      <p className="text-[#71767B] mt-1">
                        操作反馈音统一调用 <code className="tabular-nums bg-white px-1 border border-[#E2E2DF] rounded">printerAudio.playBeep()</code>，严禁引入过大或冗余的外部静态音频文件。
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-[#111827] p-5 rounded-2xl border border-[#37352F] text-[#E2E2DF] tabular-nums text-xs space-y-2">
                  <div className="text-[#7fae76] font-bold">// 快速创建自定义小票节点的标准接口声明</div>
                  <pre className="text-[#D3D1CB] leading-relaxed overflow-x-auto">
{`import { ReceiptNode } from '../types/receipt';

export const MY_CUSTOM_VIP_NODE: ReceiptNode = {
  id: 'node-vip-gold-01',
  name: '黑金会员权益卡 (GS B Invert)',
  text: '★ 黑金尊贵会员专属打折 8.8 折 · 已扣减 68.00 元 ★',
  type: 'banner',
  align: 'center',
  scale: '1x',
  scaleWidth: '1x',
  scaleHeight: '2x',
  invertPrint: true,            // 对应 ESC/POS 指令: 1D 42 01 (GS B 01)
  doubleStrike: true,           // 对应 ESC/POS 指令: 1B 45 01 (ESC E 01)
  wrapStyle: 'black_invert_banner',
  paddingTopDots: 8,
  paddingBottomDots: 8,
  fontSizePt: 10,
};`}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Bar */}
        <div className="px-5 py-3 border-t border-[#E2E2DF] bg-white flex items-center justify-between text-xs text-[#8A9096] tabular-nums flex-shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#4d7a45]"></span>
            <span>Thermal Studio Architecture Guide · All Components Synchronized</span>
          </div>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onClose();
            }}
            className="px-4 py-1.5 rounded-lg bg-[#111827] hover:bg-black text-white text-xs font-sans font-medium transition cursor-pointer"
          >
            完成阅读并返回工作区
          </button>
        </div>

      </div>
    </div>
  );
};
