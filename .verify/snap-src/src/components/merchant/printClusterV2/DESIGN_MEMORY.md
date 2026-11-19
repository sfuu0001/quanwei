# DESIGN MEMORY: URBAN RADAR 工业中枢设计记忆库

## 编号: DM-UR-2026-004
**模块名称**: 横向 3D 焦点画廊 (Circular Gallery Focus View) 交互与定制属性系统  
**对标组件**: [React Bits Circular Gallery](https://reactbits.dev/c/components/circular-gallery?bend=0&borderRadius=0.04&scrollSpeed=3.1&scrollEase=0.1)  
**设计归档时间**: 2026-09-26  
**系统分类**: 硬件档口集群视图模式 / 视觉动效与操作工效学 (Ergonomics)  

---

### 一、 设计意图与业务背景 (Context & Problem Statement)

在餐饮档口与工业厨房硬件管理系统（URBAN RADAR V3.4-PROD）中，管理人员往往需要在一个屏幕内同时监控多台不同制式、不同协议的打印机（LAN、Wi-Fi、BLE 5.2、RS232/TSPL）。

- **卡片矩阵视图 (Grid)**：适合全局一览，但各卡片平铺且信息密集，注意力容易分散。
- **表单列表视图 (List)**：适合高密度参数排查，但缺乏直观的硬件视觉状态反馈。
- **横向 3D 焦点画廊 (Circular Gallery Focus)**：旨在提供一个**高聚焦度、沉浸式巡检**的控制台模式。通过类似转盘雷达的横向排布，操作员能够一次聚焦并微调单一档口硬件，同时清晰感知临近档口的运转与预警状态。

---

### 二、 核心设计逻辑与三卡片约束 (Core Design Logic)

#### 1. 严格的三卡片视口约束 (Max 3 Visible Constraint)
- 无论屏幕分辨率如何，横向可视区域**最多只渲染展示 3 个硬件节点卡片**（左 - 中 - 右）。
- 超出视口范围（差值距离 $\Delta \text{Index} \ge 2$）的节点进行视口剔除（DOM 级跳过渲染），避免不必要的重绘开销，保障 60 FPS 平滑过渡。

#### 2. 焦点与外围降级虚化模型 (Depth of Field & Degradation Model)
- **中心焦点卡片 (Center Focus Card, $\Delta = 0$) [REV-3 终极原生像素 1:1 绝对零模糊根治规范]**：
  - **缩放比例**: **严格回归原生 `scale(1.0)`**（彻底废除 `scale(1.05)`）。
    - *模糊机理根因*：在 Chromium / WebKit 渲染引擎中，任何非整数倍放大（如 1.05x）均会将 DOM 栅格化后在 GPU 纹理显存中施加双线性插值，导致矢量字体、条形码细线与点阵图标产生轻微发虚。
    - *视觉落差解决*：保持中心卡片 1:1 物理像素不变，外围卡片设定为 `scale(0.85)`，自然拉开 18% 的主次视觉聚焦差。
  - **图层栅格优化**: 中心卡片声明 `willChange: 'auto'` 并卸载 `transform-gpu`，坐标严格声明为 `translate3d(0, 0, 0)`（`rotateY: 0`），强制由浏览器以原生视网膜高分屏矢量精度直出。
  - **清晰度与抗锯齿增强**:
    - `filter: none !important; backdropFilter: 'none';`
    - `-webkit-font-smoothing: antialiased;`
    - `-moz-osx-font-smoothing: grayscale;`
    - `text-rendering: geometricPrecision;`
  - **交互权限**: 全功能启用（出单测试、切刀复位、纸卷换新、硬件参数微调）。
  - **视觉层级**: `z-index: 30`，附带微光悬浮阴影与「焦点调度中枢 · NODE FOCUS」徽章。
- **两侧外围卡片 (Peripheral Cards, $\Delta = \pm 1$)**：
  - **缩放比例**: `scale(0.85)`，形成天然透视退缩感。
  - **降级虚化**: `filter: blur(5px)`，`opacity: 0.65`，形成强烈的景深落差，降低非焦点区域对注意力的争夺。
  - **曲率弯曲 (Bend 3D Rotation)**：依据 `config.bend` 参数施加 Y 轴旋转：
    - 左侧卡片：`rotateY(bend * 4.5deg)`
    - 右侧卡片：`rotateY(-bend * 4.5deg)`
  - **快捷交互**: 点击任意外围卡片即可丝滑将其置换至中心焦点位置。

---

### 三、 交互工效学：自动向右无限切换与悬停防扰暂停协议 [REV-2]

1. **自动向右无限切换机制 (Infinite Rightward Auto-Carousel)**：
   - 系统内置循环驱动时钟，默认以 **3.2 秒周期自动向右步进**（`activeIndex = (prev + 1) % total`）；
   - 形成如雷达连续扫描般的硬件档口不间断环形巡检。
2. **悬停与操作响应暂停防扰协议 (Hover & Interaction Safety Pausing)**：
   - **悬停即暂停 (Pause on Hover)**：光标进入画廊区域（`onMouseEnter`）时，系统自动挂起切换定时器，顶部状态徽标切换为黄橙色「悬停中 · 自动切换暂停」，确保技术人员审视参数时不发生跳切；
   - **离开即恢复 (Resume on Leave)**：光标移出画廊边界（`onMouseLeave`）后，无缝平滑恢复向右自动巡航；
   - **操作冷却防扰 (Action Cooldown)**：当操作员发生手动干预（滚轮水平滚动、点击左右箭头、点击侧卡聚焦或执行切刀/打印测试）时，自动触发 4~6 秒静默待机冷却保护，杜绝操作过程中发生意外自动翻转；
   - **手/自动一键开关**：顶部状态栏配备专用的「暂停 / 继续」轻量按钮，允许随时手动锁定巡航状态。
3. **纵向滚轮映射水平滚动 (Vertical Wheel to Horizontal Scroll)**：
   - 桌面端用户使用鼠标滚轮时，纵向滚轮为第一自然输入。
   - 组件通过非被动事件监听器（`passive: false`）拦截滚轮 `e.deltaY`，依据设定速度倍率（`scrollSpeed`）累积位移量，达到触发行程阈值后平滑推进至下一/上一卡片，无需按住 Shift 或拖拽滚动条。
2. **阻尼轻松度 (Scroll Ease)**：
   - 过渡动效统一采用工业级缓动函数：`cubic-bezier(0.16, 1, 0.3, 1)`。
   - 过渡持续时间公式：$T_{\text{trans}} = 0.38s + \text{scrollEase} \times 0.4s$。
3. **多模态导引 (Multi-modal Navigation)**：
   - 支持两侧悬浮大箭头按钮（`<` 与 `>`）。
   - 支持键盘左右方向键（`ArrowLeft` / `ArrowRight`）。
   - 支持底部节点胶囊进度条直接跳转。

---

### 四、 定制属性小组件与收纳折叠机制 (Collapsible Dropdown Widget Contract) [REV-1]

为节约垂直工作区空间，定制面板已由常开卡片优化重构为**轻量级下拉小组件 (Collapsible Dropdown Widget)**：
1. **收纳折叠态 (Default Collapsed)**：
   - 呈现为高仅 38px 的暗色精细指示条，左侧展示「定制属性面板」与当前参数微缩胶囊徽章（`弯曲: 0 · 半径: 0.04 · 速度: 3.1 · 阻尼: 0.1`）。
   - 右侧常驻快速「重置」按钮与「展开定制 / 收起配置」折叠开关。
2. **展开配置态 (Expanded Drawer)**：
   - 点击整条触发器或右侧开关，顺滑展开完整的多列滑块控制矩阵（完全对齐设计稿 `image.png`）：

| 参数名称 | 英文字段 | 取值范围 | 预设默认值 | 功能机制与视觉映射 |
| :--- | :--- | :--- | :--- | :--- |
| **字体** | `font` | Figtree / Space Grotesk / JetBrains Mono / Hanken Grotesk | `Figtree (默认)` | 控制画廊视图主标题、参数与状态标签的排版字体族 |
| **弯曲水平** | `bend` | `-5` ~ `+5` (步长 0.5) | `0` | 控制两侧卡片在 3D 透视空间的 `rotateY` 偏转弧度，数值越大呈现越强的环形包围感 |
| **边界半径** | `borderRadius` | `0.00` ~ `0.10` (步长 0.01) | `0.04` | 动态计算卡片圆角曲率半径：$R_{\text{px}} = \text{borderRadius} \times 320\text{px}$ |
| **滚动速度** | `scrollSpeed` | `1.0` ~ `8.0` (步长 0.1) | `3.1` | 滚轮加速度倍乘因子，数值越大对轻微滑动的响应越灵敏 |
| **滚动轻松度** | `scrollEase` | `0.02` ~ `0.50` (步长 0.02) | `0.1` | 滚动切换阻尼手感，影响平滑过渡的时间开销与顿挫感 |
| **重置** | `onReset` | Action | - | 一键重置为 React Bits 官方标准参数组 |

---

### 五、 防误触安全设计规范 (Industrial Safety Rules)

1. **外围卡片静默保护**：处于两侧虚化状态的卡片仅保留「点击居中」动作，屏蔽误点打印或切刀操作。
2. **中心卡片完整保真**：居中卡片内部的全部硬件操作（测试出单、切刀复位、换卷消除预警、TSPL 缝隙对齐、蓝牙握手）与矩阵视图 100% 同步，且实时向底部的「工业协议实时探针流水」输出完整指令报文。
3. **记忆持久性**：任何时候通过工具栏均可在「卡片矩阵」「表单列表」「横向画廊」之间无缝切换，集群状态与正在运行的任务完全保持连续。

---

## 编号: DM-UR-2026-005
**模块名称**: 3D 动力学倾角悬停 (Tilted Card Kinetic Hover) 系统与开关控制  
**对标组件**: [React Bits Tilted Card](https://reactbits.dev/c/components/tilted-card)  
**设计归档时间**: 2026-09-26  
**系统分类**: 卡片矩阵视效 / 3D 空间交互 (Spatial & Perspective Dynamics)  

### 一、 设计意图与视觉物理学 (Kinetic Physics Model)

在传统卡片矩阵网格中，鼠标悬停通常仅表现为简单的阴影浮起（`box-shadow`）或边框高亮。引入 **Tilted Card 3D 动力学倾斜** 旨在为工业硬件终端卡片赋予真实的物理材质感与实体操纵反馈。

1. **归一化鼠标坐标测量 (Normalized Coordinate Space)**：
   - 捕捉鼠标指针进入卡片矩形盒 (`rect = getBoundingClientRect()`) 的即时位置。
   - 将坐标原点映射至卡片中心，计算归一化相对偏移：
     $$X_{\text{rel}} = \frac{e.\text{clientX} - \text{rect.left}}{\text{rect.width}} - 0.5 \quad \in [-0.5, 0.5]$$
     $$Y_{\text{rel}} = \frac{e.\text{clientY} - \text{rect.top}}{\text{rect.height}} - 0.5 \quad \in [-0.5, 0.5]$$
2. **双轴旋转力矩与景深推进 (Biaxial Torque & Depth)**：
   - $\text{rotateX} = -Y_{\text{rel}} \times \text{maxTilt} \times 2$（纵向位移驱动 X 轴俯仰）
   - $\text{rotateY} = X_{\text{rel}} \times \text{maxTilt} \times 2$（横向位移驱动 Y 轴偏航）
   - 微幅景深浮起：`scale3d(1.02, 1.02, 1)`，并设定外层容器透视距离 `perspective: 1200px`。
3. **动态镜面高光 (Dynamic Specular Glare Reflection)**：
   - 在卡片表层覆盖一层随光标移动的辐射状聚光漫反射遮罩：
     `radial-gradient(circle 320px at X% Y%, rgba(255, 255, 255, 0.45) 0%, transparent 80%)`
   - 不透明度在悬停时升至 0.18，产生真实的亚光金属拉丝/光泽面板反光质感。
4. **弹性回归阻尼 (Spring Settle-back)**：
   - 鼠标移出（`mouseLeave`）时，通过 `transition: transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)` 顺滑归位至 `rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`，绝无生硬突变。

### 二、 效果开关机制 (Toggle Switch Contract)

为满足工业现场操作人员在「高沉浸触感」与「低干扰静态精确点击」之间的不同工作场景需求，系统在工具栏视图切换区右侧设计了**专属 3D 倾斜开关**：
- **开启状态**：卡片矩阵全面启用 3D 倾斜、光斑跟随与视差层级。
- **关闭状态**：卡片降级回原生工业级无形变边框悬停，适用于触控平板操作或精度要求极高的连续点击场景。
- **状态同步与 Toast 提示**：切换时触发系统 Toast 提示，且开关状态由顶层状态机集中响应，杜绝卡片内部状态残留。

---

## 编号: DM-UR-2026-006
**模块名称**: 卡片矩阵网格动力学运动 (Card Matrix Grid Motion) 首次启动与双排水平互斥系统 [REV-1 精确规范]  
**对标组件**: [React Bits Grid Motion](https://reactbits.dev/c/backgrounds/grid-motion)  
**设计归档时间**: 2026-09-26  
**系统分类**: 卡片矩阵动效 / 动力学网格布局 (Kinetic Grid Layout)  

### 一、 设计意图与卡片矩阵动力学模型 (Card Matrix Kinetics)

区别于脱离业务主体的背景装饰，本规范直接将 **React Bits Grid Motion 运动学机制深度注入至卡片矩阵（Card Matrix Grid）的 6 大真实硬件档口卡片中**，并根据工业严苛标准确立两大绝对刚性法则：

#### 刚性法则 1：严格纯一维水平对向互斥运动（Strict 1D Mutually-Exclusive Track）
- **禁止任何垂直轴偏移**：$Y = 0$ 严格恒定，运动方程中剔除一切纵向位移项，彻底杜绝行间错位与垂直跳动。
- **禁止任何旋转倾角与斜切**：`rotateZ = 0`，`rotateX = 0`，`skew = 0`，双排导轨始终保持绝对水平平行。
- **双排左右互斥对冲物理公式**：
  $$\text{Row}_0: \Delta X_0 = +(\text{mouseLerpX} + \text{ambientSineX}) \quad \text{px}$$
  $$\text{Row}_1: \Delta X_1 = -(\text{mouseLerpX} + \text{ambientSineX}) \quad \text{px}$$
  当上排向左移动时，下排必然等量向右对向展开；反之亦然，如精密磁悬浮对列导轨般严丝合缝。

#### 刚性法则 2：绝对零模糊规范（Zero-Blur Contract）
- 卡片矩阵全生命周期（进场动画、光标漂移、静止）**严格执行 `filter: none` 与 `backdrop-filter: none`**。
- 不采用降低透明度（`opacity` 恒为 1）导致的字体边缘半透明失真，确保工业档口名称、IP 地址、出纸速度与报警标签在任何运动瞬时均达到 100% 锐利高保真度。

---

### 二、 运行阶段契约 (Lifecycle Stages) [REV-3 极速阻尼与沉浸式平稳交错模型]

1. **第一帧开始非屏幕区域对向缓速推进入场 (Calm First-Frame Entrance)**：
   - 彻底优化入场速度，杜绝过快闪掠带来的眩目感：
     - **一层（上排：01#、02#、03# 卡片）**：第一帧位于**最非屏幕区域极右侧**（`translate3d(100vw, 0px, 0)`），自右向左平缓推进滑入；
     - **二层（下排：04#、05#、06# 卡片）**：第一帧位于**最非屏幕区域极左侧**（`translate3d(-100vw, 0px, 0)`），自左向右对向平缓推进滑入；
     - **入场总时长延长至 2.6 秒**，配合平滑缓出阻尼曲线 `cubic-bezier(0.2, 1, 0.3, 1)`，如磁悬浮列车进站般沉稳自然入场归位，全程严格 $Y \equiv 0$ 且零模糊。
2. **常态光标悬浮超低频交错操作动力学 (Ultra-Smooth Damped Kinetics)**：
   - 线性插值阻尼因子大幅下调（从 0.065 降至 0.028，沉稳阻尼感提升 2.3 倍）；
   - 自生正弦呼吸角频率自 0.022 降低至 0.008（极平缓起伏，幅度限制在 2.4px 以内）；
   - 右上角配备常驻的阻尼速度微调按键（`平稳 1.0x` / `极缓 0.5x`），供技术人员随心切换。
3. **效果开关独立控管**：
   - 工具栏提供独立的「**网格运动**」开关，关闭后卡片双排即刻平滑回正至绝对零位静态排布。

---

## 编号: DM-UR-2026-007
**模块名称**: 拆分文本动态排版动画 (Split Text Kinetic Typography) 首次加载与刷新系统  
**对标组件**: [React Bits Split Text](https://reactbits.dev/c/text-animations/split-text)  
**设计归档时间**: 2026-09-26  
**系统分类**: 文本动效 / 动态排版 (Text Animations & Kinetic Typography)  

### 一、 设计意图与文字分词动力学模型 (Typography Kinematics)

当用户首次打开应用或执行页面刷新时，传统的静态标题文本缺少科技感与呼吸感。引入 **React Bits Split Text** 组件，将关键字符进行精细分词并注入错位入场动力学：

1. **多粒度分词策略 (Tokenization Engine)**：
   - **字符级分词 (`chars`)**：针对中文主标题与精细标题，将字符串拆解为独立字元单字，保留全角/半角空格占位（`\u00A0`），杜绝排版塌陷；
   - **词组级分词 (`words`)**：针对英文长标语或长参数行，以空格为边界按单词步进滑入。
2. **阶梯时序与缓动动力学 (Staggered Delay & Spring Curves)**：
   - **初始前置等待**：`initialDelay: 60ms ~ 100ms`，确保页面 DOM 布局完全渲染后启动字体微动；
   - **单字级差延时**：$\Delta t = \text{initialDelay} + \text{index} \times \text{delay}$（主标题 22ms/字，流水标题 12ms/字）；
   - **位移与不透明度插值**：
     - 入场起点：`translate3d(0, 24px, 0)`，`opacity: 0`；
     - 终点目标：`translate3d(0, 0, 0)`，`opacity: 1`；
     - 缓动函数：`cubic-bezier(0.16, 1, 0.3, 1)`，呈现微弹簧回正质感。
3. **落地关键场景应用 (Deployed Surfaces)**：
   - **控制台主标题**：`URBAN RADAR 档口打印集群配对连接与硬件管理中枢`（逐字动感跃出）；
   - **协议架构副标题**：`CAN-BUS / TCP-IP 9100 / BLE 5.2 低延迟硬件调度中枢 · 实时心跳监控`；
   - **实时协议探针流水看板标题**：`INDUSTRIAL ESC/POS · TSPL BUS STREAM // 工业协议实时探针流水`。
4. **无障碍与 SEO 保障 (Accessibility & Semantic Quality)**：
   - 外层包裹器统一注入 `aria-label={text}`，确保读屏器与辅助设备将文本作为一个完整句段正确朗读，杜绝分词对无障碍访问的破坏。

---

## 编号: DM-UR-2026-008
**模块名称**: 双端视口物理隔离与移动端安全占位系统 (Dual-Terminal Isolation & Mobile Placeholder)  
**设计归档时间**: 2026-09-26  
**系统分类**: 响应式架构 / 人机工效隔离 (Responsive Architecture & Ergonomic Isolation)  

### 一、 设计意图与工业人机工效隔离契约 (Industrial Ergonomic Isolation)

本系统为重度工业硬件调度中枢（支持 6 路高并发 ESC/POS、TSPL 协议总线监听、纯一维双排水平互斥网格运动与 3D 动力学画廊巡检）。在手持移动小屏设备上强行挤压渲染会导致两类致命隐患：
1. **触控误操作隐患**：移动端小屏幕在滑动时极易误触热敏切刀复位、出纸测试或蓝牙解绑等破坏性硬件指令；
2. **算力与视口浪费**：手持竖屏无法完整呈现多路串口报文终端与宽屏矩阵排布。

### 二、 双端隔离与移动占位规范 (Isolation & Placeholder Rules)

1. **视口隔离断点分水岭**：
   - 以 `md: 768px` 为硬性隔离分水岭：
     - `< 768px`：自动拦截并呈现专用的 **`MobilePlaceholderView`（手机端留空安全占位符）**；
     - `≥ 768px`：自动加载完整的工业桌面主控台。
2. **移动端占位符视觉标准 (`MobilePlaceholderView`)**：
   - **品牌统一性**：继承 `URBAN RADAR` 深蓝工控视觉与 V3.4 标识；
   - **设备识别与提示**：直观展示智能手机与工控宽屏终端的隔离示意图标，明确告知当前设备处于安全占位模式；
   - **后台硬件监听概览**：即使处于占位状态，仍然实时同步展示底层 6 节点集群的在线状态（`onlineCount / totalCount`），确认总线通信安全；
   - **工效学指引**：明确标注建议分辨率（`≥ 768px`）及所支持的工业总线协议；
   - **应急调试通道 (Debug Override)**：提供「临时以桌面视图强制展开」功能，方便现场调试工程师在手机端临时检查桌面视图，并配有顶部常驻的「返回手机占位符」一键切回通道。

---

## 编号: DM-UR-2026-009
**模块名称**: 卡片大图标居中实时联动热更新动画与悬停翻页收纳系统 (Kinetic Hardware Centerpiece & Hover Flip-Card Architecture)  
**设计归档时间**: 2026-09-26  
**系统分类**: 交互动效 / 3D 翻转卡片与硬件拟态 (3D Flip Architecture & Kinetic Skeuomorphism)  

### 一、 设计意图与界面层次重构 (Ergonomic Visual Hierarchy)

在默认状态下，卡片若平铺大量的监控数据、文字说明与四枚操作按钮，会使得集群矩阵显得密密麻麻、视觉负担沉重，无法快速建立对档口硬件物理形态的直觉认知。
因此构建**「正面大图标实时联动热更新 + 悬停翻页渐显收纳原有控制面板」**的双层交互空间：

### 二、 正面常态视觉规范 (Front Face: Kinetic Large Graphic)

1. **居中大图标与硬件机体拟态**：
   - 居中呈现 112px × 96px 大尺寸硬件机体拟态插画，配有深灰金属出纸口槽位；
   - 背景注入微弱工业点阵蓝图纹理（`[background-size:12px_12px]`），增强仪器感。
2. **实时联动热更新动画矩阵 (Live Reactive Animations)**：
   - **01# 后厨炭烤 (80mm Thermal)**：
     - 热敏小票持续匀速滑出（`anim-slide-paper`），伴随切刀就绪绿色雷达波与微步进齿轮旋转；
   - **04# 标签机 (TSPL Label - 截图同款)**：
     - 模切黄色虚线边框不干胶标签，叠加翠绿色激光对焦扫描线（`anim-scan-laser`）与 2.0mm 缝隙定位；
   - **02# 收银副机 / 03# 水吧冷饮 / 05# 随车便携**：
     - 随实际连接状态同步展示快速吐纸、热气与红外蓝牙低延迟波纹。
3. **关键数据实时透传**：
   - 顶部标明实时协议通道（如 `TSPL 203DPI 实时探针`）；
   - 底部指示当前纸卷余量与翻页提示胶囊（`悬停翻页展开控制中枢`）。

### 三、 悬停翻页收纳机制 (Back Face: Flip & Reveal Architecture)

1. **3D 翻转动力学 (Kinetic 3D Flip)**：
   - 卡片核心区构建独立视距空间（`[perspective: 1200px]` 与 `[transform-style: preserve-3d]`）；
   - 翻转缓动周期：`0.55s cubic-bezier(0.16, 1, 0.3, 1)`；
   - 鼠标悬停（`hover`）即平滑旋转 `rotateY(180deg)`，优雅翻页收纳展开原有完整内容。
2. **原版内容完整保留 (Screenshot Content Fidelity)**：
   - 翻转后呈现原截图中的全套元素：
     1. 硬件实时状态条（如 `热敏头实时步进吐纸中 · DISPATCHING`）；
     2. 2x2 硬件高级四宫格（规格、工作温度、切刀行程、纸卷余量）；
     3. 纸卷仓消耗百分比进度条；
     4. 底部全部四枚操作按键（`测试出单`、`切刀复位`、`进纸5mm`、`硬件设置`）。
3. **图钉常驻机制 (Pin Lock Override)**：
   - 右上角配备微型图钉（`Pin`）按钮。点击后可锁定当前卡片处于翻转展开状态，防止工程师在调试出纸或进纸时因光标微移误触翻回，兼顾极致动效与严苛工业实用性。

---

## 编号: DM-UR-2026-010
**模块名称**: React Bits Glide Select 滑动选择器微交互与整洁双轨工具栏系统 (Glide Select Micro-Interaction & Orderly Toolbar System)  
**对标组件**: [React Bits Glide Select](https://reactbits.dev/c/micro/glide-select)  
**设计归档时间**: 2026-09-26  
**系统分类**: 导航与过滤 / 微交互动效 (Navigation & Micro-Interactions)  

### 一、 设计意图与界面秩序重组 (Eliminating Visual Clutter)

原工具栏在不同断点下呈现出元素散落、按钮长短不齐、换行割裂的杂乱现象（筛选按钮突兀折行漂浮，与配对按钮两极分化）。
本模块以 **React Bits Glide Select** 微交互规范为核心，重塑为工业双轨制高秩序工具栏：

### 二、 Glide Select 物理滑块动力学模型 (Gliding Physics)

1. **几何连续形变滑块 (Gliding Pill Geometry)**：
   - 摒弃传统瞬时切换的粗糙高亮，使用底层单一绝对定位的高精度滑块（`div.absolute`）；
   - 根据子选项几何尺寸实时计算 `offsetLeft` 与 `offsetWidth`，通过 `translate3d(left, 0, 0)` 与 `width` 双重平滑插值；
   - 缓动函数：`cubic-bezier(0.16, 1, 0.3, 1)`，耗时 `0.26s`，零卡顿，无布局重排（Zero Layout Shift）。
2. **光标悬停预滑与记忆回滑 (Hover Preview & Memory Re-entry)**：
   - 鼠标滑过选项时，高亮滑块灵敏提前预滑至目标项进行视觉反馈；
   - 鼠标移开时，滑块平顺优雅地回弹归位至当前实际生效选中的项目上，符合 React Bits 原版特有的 *“The highlight remains on the row where pointer last left, ensuring re-entry glides from that point”* 工艺。

### 三、 整洁双轨工业控制台架构 (Orderly Dual-Track Console)

1. **主控调度上轨 (Upper Master Dispatch Track)**：
   - **视图模式 Glide Select**：`[ ⊞ 卡片矩阵 | ☰ 表单列表 | ◫ 横向画廊 ]`；
   - **紧凑动力学胶囊**：将 `3D倾斜` 与 `网格交错` 归集于一体化微型开关组中，消除孤立色块；
   - **轻量搜索框**：内嵌快捷清除与键盘焦点；
   - **高频操作按钮群**：精简文案为 `[ 测通全网 ]` 与 `[ 切刀巡检 ]`，搭配右侧高对比度的主行动点 `[ + 配对新打印机 ]`，整排绝对对齐。
2. **状态分流下轨 (Lower Status Filter Track)**：
   - 采用精致 1px 工业分界线与上轨相隔；
   - **状态总线 Glide Select**：集成 `全部 (6)`、`出单中 (1)`（绿色实心点）、`待命中 (2)`（蓝色点）、`需换纸 (1)`（黄色点）、`离线 (1)`（红色点）动态指示；
   - 右侧实时同步集群纳管概况（`已纳管 6 节点 · 3 在线就绪`）与一键「重置过滤」快速通道。

---

## 编号: DM-UR-2026-011
**模块名称**: 四维遥测指标卡片可收纳折叠底座系统 (Collapsible Telemetry Deck & High-Density Docking Architecture)  
**设计归档时间**: 2026-09-26  
**系统分类**: 仪表盘收纳 / 空间工效学 (Dashboard Docking & Spatial Ergonomics)  

### 一、 设计意图与垂直空间优化 (Vertical Screen Estate Recovery)

在默认状态下，顶部 4 张大尺寸遥测卡片（拓扑、队列、延迟、耗材）横向铺开占据约 120px 的垂直空间，压迫了核心卡片矩阵与画廊在标准笔记本屏幕（如 1366×768、1920×1080）上的可视高度。
本模块设计了**一键收纳折叠底座**，允许用户在「沉浸式四维指标看板」与「单行高密度遥测仪表条」之间自由切换，释放超过 75% 的顶部空间。

### 二、 运行形态与双模态架构 (Dual-Mode Architecture)

1. **展开态 (Expanded 4-Card Full Deck)**：
   - 保留原版完整的 4 张大卡片（带实时雷达心跳、动态进度条、告警动效）；
   - 顶部右上角常驻 `[ 收纳指标看板 ▴ ]` 操作按钮，点击即刻触发淡出收起动画。
2. **收纳态 (Docked High-Density Strip)**：
   - 压平为高度仅 36px 的一体化精简工业仪表条；
   - 四维核心遥测指标以胶囊微芯片形态水平对齐：
     - 拓扑: `4/6 在线 (66.7%)`
     - 队列: `0 PEN (ZERO LOSS)`
     - 延迟: `11.3ms AVG`
     - 存纸: `66.2% (1台待换)`
   - 右侧提供清晰的 `[ 展开四维看板 ▾ ]` 操作，一键随时还原。
3. **状态持久化 (Persistence Contract)**：
   - 用户收纳偏好自动写入本地存储（`localStorage.getItem('urban_radar_telemetry_docked')`），刷新页面或重开应用时保持用户的收纳偏好习惯。

---

## 编号: DM-UR-2026-012
**模块名称**: React Bits Fuse Button 熔断微交互按钮与高阶工控操作条布局 (Fuse Button Micro-Interaction & Industrial Action Strip Architecture)  
**对标组件**: [React Bits Fuse Button](https://reactbits.dev/c/micro/fuse-button)  
**设计归档时间**: 2026-09-26  
**系统分类**: 动作执行与二次确认 / 微交互动效 (Action Execution & Micro-Interactions)  

### 一、 设计意图与工控误触防护 (Ergonomic Safety & Tactile Delight)

在打印机机群管理中，直接触发「测试出单」、「切刀复位」、「进纸」或「重新握手」等硬件动作，如果没有任何物理反馈或撤销窗口，极易造成纸张浪费或切刀频繁磨损。
对标 **React Bits Fuse Button**，设计了**带底缘动态燃烧引信（Lit Fuse Wire）与模糊交叉渐变（Crossfade）**的熔断按键体系：

### 二、 Fuse Button 三相微交互动力学 (Tri-Phase Dynamics)

1. **静息相 (Idle Face)**：
   - 雅致浅色工业按键表面，内嵌 13px 矢量工控图标与紧凑标签（如 `[ 📄 测试出单 ]`、`[ 🔄 切刀复位 ]`、`[ ↓ 进纸5mm ]`）。
2. **引信点燃与撤回期 (Armed / Burning Fuse Window)**：
   - 按下触发后，底边立刻生成动态高光引信燃烧丝（Lit Fuse），带有白炽火花爆裂微光（`animate-ping` 伴随黄色扩散光晕）；
   - 按键表面平滑淡入倒计时与撤销文案（如 `[ ⟳ 出单中 (撤销) ]`、`[ ⟳ 复位中 (中止) ]`）；
   - 支持光标悬停冻结引信（`pauseOnHover`），若用户在窗口期内再次点击，立即触发 `onUndo` 撤回物理动作并熄灭引信，安全感极强。
3. **熔断完成相 (Done Face)**：
   - 引信烧至终点时触发完成态，柔和过渡至高辨识度绿色对勾态（如 `[ ✓ 已出单 ]`、`[ ✓ 切刀就绪 ]`）；
   - 停留 850ms 庆祝反馈后，平滑回弹归位至静息相，等待下一次调度。

### 三、 统一四键矩阵布局 (Orderly 4-Key Action Strip)

- 卡片底部收纳操作区统一为 `3枚等宽 FuseButton 动作键 + 1枚右置独立正方形设置键 (w-7 h-7)`；
- 兼顾 `POS-80 厨房出单`、`TSPL 标签打标`、`水吧出票` 与 `手持便携` 各种特定硬件动作；
- 工具栏的 `[ 测通全网 ]` 与 `[ 切刀巡检 ]` 同步升级为 FuseButton，全局保持工业机械微动质感的一致性。

---

## 编号: DM-UR-2026-013
**模块名称**: 图标字体令牌保护网与新版界面旧规则豁免系统 (Icon-Font Token Guard & Legacy Rule Opt-out)  
**事故类型**: 全局令牌污染 / 层叠特异性事故 (Design-Token Pollution via Global Cascade)  
**设计归档时间**: 2026-09-27  
**系统分类**: 设计令牌治理 / 排版基线 (Design-Token Governance & Typography Baseline)  
**关联方法论**: `FRONTEND-PORT-VERIFICATION-METHODOLOGY.md` (MTH-FE-2026-001)

### 一、 事故现象与根因 (Incident & Root Cause)

新版「档口小票拆单打印」界面接入商家工作台后出现**图标字体乱码**：全部 70 个图标连字失效，
退化为 `grid_view` / `tune` / `radar` / `add_to_queue` 等**纯文本字面量**显示；
并因单枚图标宽度由 20px 膨胀至 93.9px，把单排工具条挤爆，产生**行间压字重叠**。

**根因（已由浏览器对照实验证实）**：`src/index.css` 的

```css
.merchant-workspace-readable * { font-family: 'Space Grotesk', … , sans-serif; }
```

给商家工作台内**每个元素**强设 font-family，包含 `<span class="material-symbols-outlined">`。
该规则与 Google Fonts 的 `.material-symbols-outlined` **特异性完全相同 (0,1,0)**，
而应用 CSS 包在 `index.html` 字体 `<link>` **之后**注入 → **源码顺序决定后者胜** → 连字 `liga` 失效。

> **排除项**：与网络 / CDN 可用性**无关**。实测 `document.fonts.check('20px "Material Symbols Outlined"') === true`，
> 字体早已下载完成，纯属层叠覆盖。故"补字体外链""换 CDN"均无法修复。

### 二、 对照实验实测数据 (Controlled A/B Measurement)

同一个 `.material-symbols-outlined` 探针，分别置于工作台容器内外：

| 探针位置 | computed `font-family` | 几何宽度 | 判定 |
| :--- | :--- | :--- | :--- |
| 工作台**外** | `Material Symbols Outlined` | **20.0px** | ✅ 真字形 |
| 工作台**内** | `Space Grotesk` | **93.9px** | ❌ 退化文本 (+370%) |
| `.pcv2-root` 内（修复前） | `Space Grotesk` | **93.9px** | ❌ 同样中招 |

同时采集到 `.merchant-workspace-readable` 的**字号放大污染**与**未污染基线**：

| Utility | 未污染基线 | 工作台内（污染） | 偏差 |
| :--- | :--- | :--- | :--- |
| `text-[8px]` | 8px / lh 12px | 11px / lh 14.85px | **+37.5%** |
| `text-[9px]` | 9px / lh 13.5px | 11px / lh 14.85px | **+22%** |
| `text-[10px]` | 10px / lh 15px | 11.5px / lh 16.1px | **+15%** |
| `text-[11px]` | 11px / lh 16.5px | 12.5px / lh 18.125px | **+13.6%** |
| 继承基准字号 | **16px** | 14px | **−12.5%** |

> **基线规律**：未污染时 line-height 恒为 **1.5 × 字号** —— 源于 Tailwind preflight 的 `line-height: 1.5`
> 以**无单位数**继承，故每个元素按自身字号重算。这一规律使豁免可以写成 `line-height: inherit`（精确语义还原），
> 而无需拍定绝对值。

### 三、 三条污染路径与对应修复 (Three Vectors & Their Fixes)

1. **字体令牌失守** → `.material-symbols-outlined` / `[class*='material-symbols']` 以 `!important` 夺回
   `'Material Symbols Outlined'`，并自带 `font-feature-settings: 'liga'` 与 `-webkit-font-smoothing: antialiased`，
   使项目**不再依赖 CDN 样式表的层叠顺序**。刻意**不设** `font-size` / `line-height`，尺寸交还源工程的 `text-[Npx]`。
   该修复作用于**全站**，不止新界面。
2. **字号被放大** → 采用 `.merchant-workspace-readable .pcv2-root .text-\[Npx\]` 三段式子树豁免
   （特异性 (0,3,0) + `!important`，压过旧规则 (0,2,0) + `!important`），仅覆盖 `[8px] [9px] [10px] [11px]` 四档。
3. **继承基准被压小** → `.merchant-workspace-readable .pcv2-root { font-size: 16px; }`
   （特异性 (0,2,0) > 旧规则 (0,1,0)，旧规则本身无 `!important`，故无需 `!important`）。

> **豁免范围界定依据**：源工程字号用量分布为 `text-[6px]`~`text-[36px]` 共 18 档，
> **仅 4 档**落入旧规则放大区；旧规则另行命中的 `text-xs` / `font-label-*` / `text-label-*` /
> `font-body-sm` / `text-body-sm`，在源工程中**用量为 0**，故不追加豁免。

### 四、 铁律 (Ironclad Constraints)

1. **禁止**任何新增的**后代通配 / 属性通配选择器**（`X *`、`X [class*=…]`）设置 `font-family`。
   全站统一字体只允许作用于宿主自有的**语义容器类**。
2. **不得删除**图标字体保护网；其 `!important` 是必需的 —— 非 important 规则永远输给 important，提高特异性亦无用。
3. 修复"旧规则波及新界面"一律采用**子树豁免**，**严禁**直接改动旧规则（会破坏既有界面可读性策略，构成回归）。
4. 修复后必须**穷尽枚举**该容器的全部规则以封闭污染面。本次已确认该块**只**改
   `font-family` / `font-size` / `line-height` 三属性，无颜色 / 背景 / 内边距污染。

### 五、 修复后复测 (Post-Fix Verification, 真实工作台上下文)

```
degradedIcons    = 0 / 70          （修复前 70 / 70 全退化）
overflowingElements = 0
flowOverlaps     = 0
baseFontSize     = 16px            （修复前 14px）
text-[9px]  = 9px  / 13.5px  ✅ 与基线逐位一致
text-[10px] = 10px / 15px    ✅
text-[11px] = 11px / 16.5px  ✅
bodyFontFamily = "Space Grotesk"   （项目字体令牌，符合既定决策）
runningAnimations = 245            （源工程 8 个关键帧全部活跃）
```

**旧界面零回归**：`.merchant-workspace-readable` 内旧组件实测仍保持 **11 / 11.5 / 12.5px** 放大，可读性策略未被破坏。

---

## 编号: DM-UR-2026-014
**模块名称**: 新版档口打印集群真实接线架构 (Real-Device Wiring Architecture for Print Cluster V2)  
**决策来源**: 用户决策「把新版接上真实打印机」  
**设计归档时间**: 2026-09-27  
**系统分类**: 数据接线 / 硬件指令下发 (Data Wiring & Hardware Dispatch)  
**关联**: 取证报告 `PRINTING-MODULE-V1-V2-COMPARISON.md` §10 · 方法论 `MTH-FE-2026-001`

### 一、 设计意图与问题背景 (Context)

新版界面（`printClusterV2`）系 1:1 移植自外部参考工程，其 `source/` 层为**演示原型**：
自带写死的 6 台虚拟打印机、6 条伪造遥测报文，以及 **19 处无依据的硬件成功提示**
（如「已发送 ESC-POS 测试凭条并成功全切」「配置已写入 EEPROM 存储」），
而实测点击全部按钮**未产生任何真实网络请求**。

与此同时，该模块**自己写下了相反的规矩**：`src/utils/printClusterCommands.ts:9-11`
记录既定产品决策「**方案 A：信道不支持时不降级模拟、不假报成功**」。

本次接线即把该模块从「高保真模拟器」改造为「真实控制台」，同时**坚持方案 A**。

### 二、 架构总则 (Architecture Principles)

1. **视觉层零改动**：`source/components/*` 的 20 个展示组件布局不动，仅承载新增数据字段的呈现。
   —— 1:1 的设计资产不被数据接线破坏。
2. **单一汇聚点改造**：数据与动作只经 `source/App.tsx` 一处汇聚，因此只改这一个文件即可完成接线，
   避免在 24 个文件里做 props 穿透。
3. **桥接层独立成目录** `bridge/`，与视觉层、未挂载的 `desktop/` 层解耦，可被三方复用。
4. **不伪造原则**：任何缺失字段一律「明确降级 + 如实文案」，缺数据就显示「未采样」「—」，
   而不是填一个好看的数值。

### 三、 三层结构 (Three-Layer Structure)

| 层 | 文件 | 职责 |
| :--- | :--- | :--- |
| **适配层** | `bridge/stationAdapter.ts` | `PrinterStation`(真实, 20 字段) → `PrinterNode`(视觉, 21 字段)。两侧仅 `id`/`name` 重叠，其余字段按语义映射：`sensorStatus.paperOut` → 纸路二态、`pingLatencyMs` → 链路延迟、`categoriesHandled` → **拆单品类标签** |
| **数据层** | `bridge/useRealPrinters.ts` | 读 `localStorage.obsidian_printer_stations`（云端映射 `cloudbase.ts:2141-2147`）；跨标签页 `storage` 监听；写回时派发 `obsidian_printer_stations_changed`；`useLocalBridge` 真实轮询打印桥 |
| **动作层** | `bridge/nodeActions.ts` | 12 种动作 → 三条真实通道（GDI 桥 / ESC-POS 裸字节 / 明确不支持）；`probeFleet` 真实可达性探测；`runFleetCutterCheck` 逐档口下发聚合 |

### 四、 动作到真实通道的映射表 (Action→Channel Matrix)

| 动作 | GDI 桥在线 | 网口 / WiFi | 蓝牙 | USB | 其它 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **出单测试** | ✅ 完整排版真出纸 | ✅ ESC/POS 自检字节 | 有 GATT 句柄则发，否则明确拒绝 | 明确拒绝（需 WebUSB 授权） | 明确拒绝 |
| **切刀复位** | — | ✅ `GS V` | 明确拒绝 | 明确拒绝 | 明确拒绝 |
| **进纸 / 进纸对齐** | — | ✅ `1B 4A` / `1B 64` | 明确拒绝 | 明确拒绝 | 明确拒绝 |
| **蜂鸣静音** | — | ✅ `1B 42 00 00` | 明确拒绝 | 明确拒绝 | 明确拒绝 |
| **信号寻向** | — | ✅ `1B 42 05 05`（鸣响） | 明确拒绝 | 明确拒绝 | 明确拒绝 |
| **唤醒出纸 / 软重启** | — | ✅ `1B 40` 初始化（文案如实区分「非断电重启」） | 明确拒绝 | 明确拒绝 | 明确拒绝 |
| **换新纸卷** | ✅ **真实写回** `sensorStatus.paperOut=false` + `status=online` | 同左 | 同左 | 同左 | 同左 |
| **保存硬件参数** | ✅ **真实写回** 名称 / IP / 端口（schema 外字段如实告知仅在会话内生效） | 同左 | 同左 | 同左 | 同左 |
| **配对入网** | ✅ **真实追加** `PrinterStation` 并落库（含真实 id 生成） | 同左 | 同左 | 同左 | 同左 |
| **缝隙对齐** | ❌ TSPL 专有指令，GDI 无法注入 → 引导至标签机自带工具 | — | — | — | — |
| **蓝牙重新握手** | ❌ 需先在蓝牙管理建立 GATT | — | — | — | — |

### 五、 诚实回报契约 (Honest Result Contract)

```ts
NodeActionResult {
  ok: boolean;
  outcome: 'success' | 'unsupported' | 'failed';   // 界面据此分档：绿 / 琥珀 / 红
  channel: ActionChannel;                          // 真实使用的信道
  message: string;                                 // 真实结论（非模板话术）
  detail?: string;                                 // 真实测量值或失败原因
  at: string;                                      // 真实时间戳
}
```

**关键约定**：`unsupported`（能力问题）与 `failed`（通信问题）必须区分——
前者提示「改用网口或蓝牙机」，后者提示「未能送达 + 已尝试的路径 + 排查建议」。
两者都不允许出现「成功」字样。

### 六、 修复的历史遗留缺陷 (Fixed Legacy Defects)

| 缺陷 | 位置 | 修复方式 |
| :--- | :--- | :--- |
| 网口发送**假成功** | `escpos.ts` `sendBytesToNetworkOrWifi` | 原在空 catch 后播「模拟进度」并无条件 `return {success:true}` —— 方案 A 的实际破口；现改为如实返回失败原因与排查建议 |
| **死事件** | `obsidian_printer_stations_changed` | 全仓从未被 dispatch（`desktop/DesktopConsole.tsx:143` 的监听器是死代码）；现由 `writeStations` 真实派发 |
| **死 prop** | `Header.onRefresh` | 声明后被解构丢弃，「全网测通」在 UI 上完全无入口；现补真实探测按钮 |
| **静态伪装** | `Header` 的 `SYSTEM HEALTHY` | 写死文案，0 台在线时也显示健康；现由真实在线台数派生为三态（未配置 / 全部在线 / N 台离线） |
| **伪造运行时长** | `Header` 的 `SYS_UPTIME` | 从写死的 382h 起算并自称「设备系统连续运行时间」；现改为真实会话时长 `SESSION_UPTIME` |
| **伪造延迟** | `App` 的 `latencyAvg` | 写死 11.4ms + 随机抖动；现取真实 `pingLatencyMs` 均值 \|\| 打印桥实测往返 \|\| `null`（显示「未采样」） |
| **类型映射漏配** | `desktop/DesktopConsole.tsx` `STATION_TYPE_MAP` | 真实工程存在 `stationType:'fry'` 但映射表未含 → 静默降级为 `pos`；适配层已补 |
| **伪造心跳** | `App` 的 14s 定时器 | 每 14s 生成一条编造遥测（含 `38.6°C`、`RSSI -47dBm`）；已删除，改为真实启动日志 + 真实桥状态日志 |

### 七、 新增回归闸门 (Regression Gates)

`.verify/visual-check.tsx` 的验收口径已从「渲染出演示数据」升级为「**真实数据贯通**」：

```
✅ 真实档口数据已贯通: 4/4            断言真实工程档口名出现在 DOM
✅ 拆单语义已贯通（categoriesHandled）: 4/4
✅ 演示期伪造节点已清除: 零命中
✅ 无依据的成功文案已清除: 零命中
```

配套运行时闸门 `.verify/action-audit.mjs`（在 App 加载前打桩全部真实通道后逐个点击）：

| 指标 | 接线前 | 接线后 |
| :--- | :--- | :--- |
| `fetch` | 0 | **21**（含真实 GDI 出纸 `/api/print`） |
| 真实配置写回 | 0 | **1**（`obsidian_printer_stations`） |
| 点击后 DOM 零变更按钮 | **11** | **0** |

### 八、 审计器自身的三次修正（方法论沉淀）

本次「无反应按钮」判定经历 **11 → 6 → 1 → 0**，前三个数字**全部是审计器缺陷**：

1. **陈旧 DOM 引用** —— hover 翻转卡片时 React 重建背面节点，快照引用点击落在已卸载元素 → 改为**按标签重新查询**；
2. **点击顺序** —— 工具栏「视图切换」在 DOM 顺序上先于卡片，顺点会先切走视图导致卡片卸载 → 改为**首轮逆序扫描**；
3. **快照时机** —— 卡片有约 2.6s 入场动画，首轮快照可能尚未挂载 → 改为**三轮扫描**。

> 与 `MTH-FE-2026-001` §3 第 6 条一致：**先怀疑检测器，再怀疑产品**。
> 若无这三次修正，会把 11 个正常按钮误报为「死键」，进而误导排期。

---

## 编号: DM-UR-2026-015
**模块名称**: 虚拟打印接口模型与单机接管（收纳集成）系统 (Virtual Print-Endpoint Model & Takeover Consolidation)  
**决策来源**: 用户澄清「卡片是虚拟打印接口，不是真实打印机」+ 三项已确认决策  
**设计归档时间**: 2026-09-27  
**系统分类**: 数据模型 / 订单分配架构 (Data Model & Order Routing Architecture)  
**关联**: `PRD-PRT-2026-001` · 报告 `PRINTING-MODULE-V1-V2-COMPARISON.md` §10

### 一、 模型澄清（本模块的根本框架，此前理解错误）

矩阵里的每一张卡**不是一台打印机**，而是**一个虚拟打印接口**：

| 层 | 是什么 | 界面呈现 |
| :--- | :--- | :--- |
| **虚拟接口层（主）** | 一条**订单分配规则**：接口名 + 承接的菜品品类 | 蓝色品类胶囊（烧烤串类·西式简餐 / 冷饮特调·甜品 / 全部品类） |
| **物理绑定层（次，可选）** | 该接口**可选地**链接一台真实打印机 | IP / 型号 / 信道 / 纸量 |

**由此推出的三条设计后果**（均已落地）：

1. **未绑定真实机是合法状态** —— 它仍是一条有效的分单规则，只是物理层没接机器。
   - 适配器 `isBoundToRealDevice()` = 无 `connectionType`、无 `deviceIp`、无 `macAddress`
   - 未绑定节点状态为**新增的 `UNBOUND`**，**不可用 `IDLE_SLOT`** ——
     后者会让矩阵把它渲染成「配对新打印机」空槽卡片，**抹掉它的分单规则身份**
   - 卡片显示琥珀色「未绑定真实机」标签 + 「订单将在本接口排队」
2. **接管 = 规则层的收纳集成**，不是硬件操作。文案统一为
   「把全部虚拟打印接口的出单**统一收纳**到这一个」，并明示「本操作作用于**分单规则层**」。
3. **品类胶囊是接口的身份标识**，不是附属信息。

### 二、 单机接管模式 · 已确认决策

| 项 | 决策 |
| :--- | :--- |
| 收纳目标如何确定 | **手动指定**（不由系统猜测） |
| 收纳范围 | **全部订单**（不做「只补缺」细分） |
| 解除方式 | **只手动解除**（无定时、无自动恢复） |
| 大卡片宽度 | 横跨 2 列（保留一屏看更多接口） |
| 被接管接口的表现 | 降饱和 + 「已被接管」标签，**维护按钮仍可用** |
| 动效 | 逐字浮现主文案 + 雷达波纹 + **多米诺退让**（错峰 120ms/卡） |

### 三、 三条会让功能「做了等于没做」的坑（全部已修）

| # | 坑 | 后果 | 修法 |
| :-- | :--- | :--- | :--- |
| 1 | **本机打印桥分支提前 return** | 桥在线时（真实收银机就是）永远走不到档口分支 → **接管开关完全没有效果** | 仅**接管模式**下不提前返回，使「顾客联 + 接管接口档口联」两者都出；非接管行为完全不变 |
| 2 | **`autoPrintDispatcherEngine` 的恒真分流** | `order.items.some(() => true)` → 所有在线接口都打每一单（4 台=4 张） | 改为真实品类比对，**解析不到品类时 fail-open**（宁可多打不可漏单） |
| 3 | **`getSavedStations()` 回落空数组** | 其余消费方（旧 Hub、desktop、适配器、cloudbase 默认值）一律回落 `INITIAL_PRINTER_STATIONS`，**只有派发引擎回落 `[]`** → 全新安装时界面显示 4 个接口，引擎一个都找不到，订单静默走兜底 | 统一回落同一默认值，消除 UI 与派发引擎的口径分裂 |

### 四、 验证体系（新增 `.verify/takeover-e2e.mjs`）

通用动作审计只能覆盖「未选接口时被拒绝」，故另写端到端脚本，**30 项断言全绿**，覆盖：

- 状态机：未选接口不可启用 → 二次确认（确认前不写库）→ 启用 → 解除
- 持久化：`obsidian_auto_print_policy` 的 `takeoverEnabled` / `takeoverStationId` / `takeoverStartedAt` 三个字段真实落库并刷新不丢
- 界面：接管中 / 被 XX 接管中 / 其他接口「已被接管」/ 解除后回退
- **派发行为**（打桩避免真实耗纸，同时覆盖「桥在线 + 接管」这条刚修好的路径）：
  - 接管开启 → 只向收纳接口下发，未波及其他接口，且失败如实回报
  - 接管关闭 → 饮品单只打承接 drinks 的接口、烤串单只打承接 skewers 的接口

### 五、 遗留待决（需用户拍板，非实现问题）

**本机桥在线时，档口集群分支不会执行**（既有设计）。这意味着：
- 装了桥的收银机上，「顾客联」由桥输出，而各档口的「档口联」**不会打印**；
- 因此「按品类拆单」在装了桥的机器上**实际处于休眠状态**；
- 接管是当前唯一能改变出单归属的开关（因为它被显式豁免了提前返回）。

是否要让「顾客联 + 各档口联」**并行输出**（即取消非接管模式下的提前返回），属于产品决策：
收益是拆单真正生效，代价是出纸量增加与需重新校准各档口的承接品类。

---

## 编号: DM-UR-2026-016
**模块名称**: 多协议设备链接与收纳接口改造 (Multi-Protocol Device Linking & Takeover Target Picker)  
**决策来源**: 用户确认「都按推荐」  
**设计归档时间**: 2026-09-27  
**系统分类**: 数据模型 / 设备链接架构 (Device Linking & Registry Architecture)  
**关联**: `PRD-PRT-2026-002` · 前置 `DM-UR-2026-015`

### 一、 模型分层（本次确立）

| 层 | 实体 | 职责 | 存储 |
| :--- | :--- | :--- | :--- |
| **虚拟接口层** | `PrinterStation` | 一条**分单规则**：接口名 + 承接菜品品类 | `obsidian_printer_stations` |
| **物理设备层** | `LinkedPrinterDevice` | 一台**真实打印机**：BLE / USB / 网口 / WiFi 怎么连 | `obsidian_linked_printers`（新） |

- 接口通过 **`boundDeviceId`** 引用设备；**一台设备可被多个接口共用**（但接管只认一台）。
- 未绑定设备的接口**仍是有效规则**，派发给它的订单在接口排队（沿用 `DM-UR-2026-015` 的 `UNBOUND` 语义）。

### 二、 链接态必须分两层（否则刷新后用户以为坏了）

| 层 | 含义 | 界面 |
| :--- | :--- | :--- |
| **已登记**（持久） | 寻址信息已存库 | 列表常驻 |
| **当前可用**（会话，内存 `Set`） | 本页面确实持有可写句柄 | 绿灯；否则黄灯「需重新授权」 |

WebUSB / Web Bluetooth 的授权只存在于当前页面会话，**刷新即失效**——设备不该因此从列表消失。

### 三、 关键技术约束（本次的核心认知）

> **浏览器出于安全模型无法发起任意 TCP 连接**，所以网页端**不可能**直连网口打印机的
> 9100 原始端口。网口 / WiFi 打印机的「握手」与「裸字节下发」**必须由本机打印桥代理**。

据此给桥新增两个端点（`print-bridge/bridge.js`）：

| 端点 | 作用 |
| :--- | :--- |
| `POST /api/link/probe` `{ip, port}` | `net.Socket` 真实 TCP 握手，返回**实测** `latencyMs` |
| `POST /api/print` `type:'tcp-raw'` `{ip, port, rawBase64, timeoutMs}` | 把裸字节写入 `<ip>:<port>` |

**与旧 `type:'raw'` 的区别**：旧 raw 指的是 **winspool 直通**（Windows 打印后台透传，本环境不可用），
本次新增的 **tcp-raw 是 TCP socket 直写**，两套机制不同，故旧 raw 仍保持拒绝、未放开。

**安全**：仅允许内网/本机地址（`10.` / `172.16-31.` / `192.168.` / `127.` / `169.254.`），
避免桥被当成任意端口扫描器。错误码翻译成可执行建议（`ECONNREFUSED` → 「该端口无服务，确认打印机已开机」等）。

**通道分工**：GDI 打**整张排版**，TCP RAW 打**控制指令**（切刀 / 走纸 / 蜂鸣 / 初始化）——
这正是 `printClusterCommands.ts:5-6` 记录约束的正解。

### 四、 修掉的两个"会造成幻觉"的 bug

| # | bug | 后果 | 修法 |
| :-- | :--- | :--- | :--- |
| 1 | **`probeNetworkPrinter` 恒真 + 编造延迟** | 原实现探测失败仍返回 `{online:true, latencyMs: 6~18 随机}`。**任意 IP 都会被报成已连通**，若"设备链接"建立在此判定上，店里会凭空多出几台不存在的打印机 | 改为：① 首选**桥代连 TCP**（唯一真实握手）；② 桥离线回落 HTTP 探测并**标注置信度低**；③ 都不通 → 如实 `online:false` |
| 2 | **`probeWifiPrinter` 编造 RSSI** | 给延迟 `+8`，RSSI 编成 `-48 - random(15)` | 延迟用真实测量；RSSI 返回 `null`（无线网卡层信息，浏览器与桥都拿不到） |

### 五、 命名与备注

- 改的是 **`displayName`**；`hardwareName` / `modelBrand` **只读保留**（避免丢失硬件身份）。
- 显示名**允许重复**（店里可能真有两台「后厨机」），列表用协议徽章 + 寻址副标题区分。
- 上限：显示名 24 字、备注 60 字（超长截断）。
- 三处入口：选择器行内 ✏️、接管卡片、硬件设置弹窗（第三处待 Phase 6）。
- **改名不影响打印链路**（键是 `id`），不会因改名丢绑定。

### 六、 迁移策略（安全优先）

首次读取若新键不存在而旧键 `obsidian_bt_printers` 有数据：
**先备份**（`obsidian_bt_printers_backup_v1`）→ 迁移 → 写新键；**不删除原键**，便于回滚。
`connectionType` 缺失时按 `macAddress` / `usbVendorId` / `ipAddress` 推断协议。

### 七、 验收（新增第 6 道闸门）

`.verify/linked-devices-e2e.mjs` —— **21 项断言全绿**，核心是**反向验证**：

```
✅ 幽灵 IP 必须报不可达（恒真 bug 已修）  :: online=false latency=1505 err=连接超时（>1500ms）
✅ 失败时延迟为真实测量而非编造常数      :: latencyMs=1505
✅ 真实可达主机必须握手成功（对照）      :: {"ok":true,"latencyMs":1,...}
✅ 外网 IP 被白名单拒绝
✅ 旧键已迁移 + 已备份且未删除
✅ 改名/备注持久化、硬件名未被覆盖、超长截断
✅ 按 boundDeviceId 解析接口 / 按 MAC 回落解析 / 反向解析设备
✅ 清空会话后设备仍在列表（会话可用性默认为 false）
```

> **对照组是关键**：只测"幽灵 IP 返回 false"不足以证明修复——
> 一个"永远返回 false"的实现也能通过。故必须同时验证真实可达主机返回 `ok:true`。

`takeover-e2e.mjs` 同步扩展到 **39 项断言**（新增：设备行协议徽章、所属接口、
命名面板、改名/备注持久化、硬件名不被覆盖、`takeoverStationId` 解析为设备绑定的接口）。

`npm run verify:all` → **6/6 PASS**。

### 八、 分期完成情况（按既定顺序 0→1→2→3→5→4→6→7，**全部完成**）

| 期 | 内容 | 关键产出 |
| :--- | :--- | :--- |
| **0** | 修 `probeNetworkPrinter` 恒真与编造延迟；修 USB 下发参数错位 | 见 §四；USB 改为如实拒绝（WebUSB 需已授权设备句柄，本层不具备） |
| **1** | `LinkedPrinterDevice` + `obsidian_linked_printers` + 安全迁移 | `src/types/linkedPrinter.ts` · `src/utils/linkedPrinterStore.ts` |
| **2** | 桥端 `net.Socket` RAW 直通 | `POST /api/link/probe` · `POST /api/print type:'tcp-raw'`；内网白名单 + 错误码中文解释 |
| **3** | 收纳选择器改为已链接设备列表 | 协议徽章 + 可用态灯 + 所属接口 + 命名备注入口 + 直达扫描 |
| **5** | 命名与备注 + 持久化 + **云同步** | 已注册进云同步台（`TCB_COLLECTIONS.LINKED_PRINTERS`） |
| **4** | 配对弹窗四协议分栏 + 真握手 + 诚实失败 | `PairModal` 重写：**删除 3 台写死假设备**、删除 `setTimeout(600)` 假成功、新增 USB 页签与串口真实打开；链接成功即写入注册表并自动新建虚拟接口 |
| **6** | 硬件握手复检面板 | 设备行「重新握手」：网口/WiFi 走真实 TCP 记实测延迟；蓝牙/USB/串口如实报「需重新授权」（浏览器不允许无手势静默重连） |
| **7** | 设备名册上云 | 见第 5 期 |

**验证**：`npm run verify:all` → **6/6 PASS**；
`.verify/linked-devices-e2e.mjs` **31 项**（含反向验证与对照组）；
`.verify/takeover-e2e.mjs` **39 项**。

### 九、 ⚠️ 安全上下文约束：一个会让人「换浏览器也修不好」的坑（2026-09-27 实测补录）

**现象**：用户在 `http://192.168.10.208:3210`（局域网 IP + 明文 HTTP）点「USB 链接」，
得到「握手失败：当前浏览器不支持 WebUSB」。

**真相**：**不是浏览器的问题，是访问地址的问题。**

WebUSB / Web Bluetooth / Web Serial 都是**安全上下文（secure context）专属 API**。
页面不是安全上下文时，浏览器会**直接移除这三个对象**（`navigator.usb === undefined`），
而不是在调用时抛错。实测证据：

| 访问地址 | `isSecureContext` | `navigator.usb` | `.bluetooth` | `.serial` |
| :--- | :--- | :--- | :--- | :--- |
| `http://192.168.10.208:3210`（局域网 IP） | **false** | **undefined** | **undefined** | **undefined** |
| `http://127.0.0.1:3210`（本机回环） | **true** | object | object | object |

**三条必须记住的结论**：

1. **回环地址（`127.0.0.1` / `localhost`）被视为安全上下文**，局域网 IP 不是。
   故**同机使用**时优先给 `http://127.0.0.1:3210`。
2. **跨设备访问**（手机/平板连店里电脑）时，这三类 API 在明文 HTTP 下**永远不可用** ——
   必须配 HTTPS，或用 Chrome 启动参数
   `--unsafely-treat-insecure-origin-as-secure=http://192.168.10.208:3210` 把该源标记为安全。
3. **网口 / WiFi 打印机不受影响** —— 它们经本机打印桥代连 TCP，与页面是否安全上下文无关。

> **与本项目既有建议的冲突（重要）**：此前为规避「localhost 被云 IDE 端口转发劫持」，
> 建议使用局域网 IP 访问。该建议与设备授权 API **直接冲突**：
> **看界面用局域网 IP 没问题；要配蓝牙/USB/串口设备则必须回到 127.0.0.1（同机）或上 HTTPS。**

**已落地的改进**：
- 新增 `src/utils/deviceApiSupport.ts`：诊断安全上下文与三个 API 的可用性，
  给出**真实原因 + 可执行解法**（不再笼统说「浏览器不支持」）；
- `PairModal` 增加**主动预警横幅**：非安全上下文且处于蓝牙/USB/串口页签时，
  **点之前**就告知原因与解法，并注明「网口/WiFi 不受影响」；
- `.verify/linked-devices-e2e.mjs` 增加**双向对照**（35 项断言）：
  回环地址下不得出现预警、局域网 IP 下必须出现预警 —— 防止诊断本身误报或漏报。

### 十、 本次踩到的两处自身失误（记录以备复用）

1. **PowerShell 块替换的边界启发式再次越界**：用 `^\s*\};$` 查找「函数结束行」时，匹配到了函数体内 `station` 对象字面量的 `    };`，
   导致残留 18 行孤儿代码、文件 brace 失衡（`{` 274 / `}` 275）。
   **教训**：查找结束边界时**必须查更具体的锚点**（如「函数名 + 返回类型」或包含语义的行），
   并在写入后立即做 `{` / `}` 计数校验 —— 本次正是靠计数与 tsc 报错（错误数从 164 骤降到 1）发现异常。
2. **索引 off-by-one 连犯两次**：断言 `$lines[N]` 时把 1-indexed 行号直接当 0-indexed 用。
   **教训**：脚本里先**打印候选边界索引与内容**再动手，不要凭记忆推算。

---

## 编号: DM-UR-2026-017
**模块名称**: 3D 翻面卡「命中互斥」与真点击闸门 (Flip-Card Hit-Test Exclusion & True-Click Gate)  
**决策来源**: 用户报障「点击不生效」  
**设计归档时间**: 2026-09-27  
**系统分类**: 交互可达性 / 验证方法论 (Hit-Testing & Verification)  
**关联**: `MTH-FE-2026-001` §3 第 9/10 类误报 · `AGENTS.md` §11.9

### 一、 现象与根因

用户截图报「测试出单 / 切刀复位 / 进纸5mm 点击不生效」。实测（`.verify/click-probe.mjs`）：

| 项 | 实测 |
| :--- | :--- |
| 按键自身 `pointer-events` | `auto`，祖先链全 `auto` |
| `document.elementFromPoint(按键中心)` | **正面**元素（`悬停翻页展开控制中枢`） |
| 7 个硬件按键命中采样 | **0/5**（真点击被正面吞掉） |
| 点击后的副作用 | 无动效、无遥测日志、无 Toast、无网络请求 |

**根因**：`PrinterCard` 是 3D 翻面卡，正/背两面都是 `absolute inset-0`（**同一矩形、共面**）。
`backface-visibility: hidden` **只管绘制、不管命中测试**；浏览器在共面同级元素间按 **DOM 顺序**裁决，
正面在前 → **命中永远落在正面**。翻面后背面虽然「看得见」，却「点不到」。

### 二、 修复（双层防线）

```tsx
// 正面：已翻面时交出命中测试权与可聚焦性
style={{ ..., pointerEvents: isFlipped ? 'none' : 'auto' }}
inert={isFlipped} aria-hidden={isFlipped}

// 背面：未翻面时同理
style={{ ..., pointerEvents: isFlipped ? 'auto' : 'none' }}
inert={!isFlipped} aria-hidden={!isFlipped}
```

- `inert`（React 19 原生支持）一次性移出**命中测试 / 焦点顺序 / 无障碍树**，是**语义最准确**的那层；
- `pointer-events` 保留为旧内核兜底；
- **未改动任何绘制与过渡**，翻面动效与视觉 100% 保真。

> **本项目既有正确先例**：`src/index.css:617-682` 的黑曜石会员卡 `card-flipper` 早已做了完整的命中互斥
> （隐藏面 `pointer-events: none` + `visibility: hidden` + 降 `z-index` + `translateZ(1px)` 分离共面）。
> **翻面卡这一课项目里早就上过，档口卡片是漏抄了作业。** 后续新增翻面/叠层组件，先抄会员卡那一套。

### 三、 为什么既有闸门没抓到（本条的真正价值）

`action-audit.mjs` 逐个点击了全部按钮并报告"已点击 N 个 / DOM 有变更"——
但它用的是 **`el.click()`：程序化派发，完全绕过浏览器的命中测试**。
它能证明"处理器存在"，**永远无法证明"用户点得到"**。

**新增闸门** `.verify/click-probe.mjs`（已并入 `npm run verify:all` 第 7 道）：

| 断言 | 阈值 |
| :--- | :--- |
| `buttons` | > 0（0 说明探针失效或界面未渲染） |
| `intercepted` | **= 0**（非 0 即「点击不生效」回归） |
| `silent` | **= 0**（点击后零反馈） |

**取证纪律**（否则探针自己会制造误报）：
1. **多点采样 5 点**——3D 投影下元素是**梯形**，`getBoundingClientRect()` 是**外接矩形**，中心可能落在梯形外；
2. **状态判定读 computed `transform`**——虚拟时间下会出现「`pointer-events` 已翻、几何未翻」的中间态，
   只看样式属性会把**已修好**的缺陷再报一次（方法论第 10 类误报）；
3. **翻面用产品自带的图钉**（`固定展开控制面板`）而非合成 hover——React 的 enter/leave 委托依赖
   `relatedTarget`，合成事件时而触发时而不触发，会让判定随机化。

### 四、 反向验证（逐层拆，拆到指标位移为止）

| 注入 | `intercepted` | 闸门 |
| :--- | :--- | :--- |
| 无（修复态） | 0 | PASS ✅ |
| 只反制 `pointer-events` | **0** | **仍 PASS** ⚠️ |
| 反制 `pointer-events` **且** 摘除 `inert` | **7** | FAIL ❌（正确） |

> **教训**：第一版反向注入**只拆了一层**，闸门照样全绿 —— `inert` 单独就挡住了共面正面。
> 这正是方法论第 8 类「反向测试空转」的加强版：**多层防御的修复，反向测试必须逐层拆。**
> 命令：`npm run verify:click:break`（期望 FAIL）= 闸门有效的自证。

---

## 编号: DM-UR-2026-018
**模块名称**: 本机打印桥绑定通道 (Local Print Bridge Binding)  
**决策来源**: 用户报障「点击后还是3个不生效」的二次定位  
**设计归档时间**: 2026-09-27  
**系统分类**: 打印信道架构 / 出纸通道 (Output Channel)  
**关联**: `PRD-PRT-2026-002` · 前置 `DM-UR-2026-016` · `AGENTS.md` §11.10

### 一、 二次定位的结论：三种「不生效」必须区分

用户第二次报障后，用 **CDP 内核级真实鼠标**（`.verify/real-input-probe.mjs`，L3 保真）复测：
真实 hover → 真实翻面 → 真实按下抬起，四个按键**全部有反应**（熔断动效 + 遥测行 + Toast）。
故「不生效」的真实含义是**没出纸**，而不是点不到：

| 状态 | 现象 | 本次实例 |
| :--- | :--- | :--- |
| **点不到** | 无动效 / 无 Toast / 无请求 | 上一轮已修复（共面命中互斥） |
| **点了被拒** | 熔断动效 + 琥珀 Toast | USB 卡：`需要先完成 WebUSB 授权` |
| **点了失败** | 熔断动效 + 红色 Toast | 网口卡：`192.168.1.101:9100 写入超时` |

**根因**：`INITIAL_PRINTER_STATIONS` 是工程默认演示数据，指向不存在的设备。
而**真正能出纸的通道（GDI 经本机打印桥）此前没有任何 UI 能绑定** —— 这是缺口所在。

### 二、 本次补齐的能力

| 层 | 改动 |
| :--- | :--- |
| 协议 | `PrinterProtocol` += `'bridge'`；`PROTOCOL_META.bridge` = 「本机打印桥 / GDI」 |
| 设备 | `LinkedPrinterDevice.windowsPrinterName`（Windows 打印队列名 = 真实寻址目标） |
| 接口 | `PrinterStation.windowsPrinterName`；`PrinterConnectionType` += `'bridge'` |
| 路由 | `resolveChannel` / `addressOf` 中 **`bridge` 判定必须排在 `deviceIp` 兜底之前** |
| 界面 | `PairModal` 第 5 页签「本机打印桥」：真实枚举 Windows 队列 → 选中 → 登记为已链接设备 |
| 下发 | `printLayoutViaBridge(lines, title, type, printerName)` 把队列名透传给桥 |

### 三、 实测证据

| 项 | 结果 |
| :--- | :--- |
| 枚举 | `队列 4 台 / 默认 POS-80`（POS-80 / OneNote / Print to PDF / Fax） |
| 真实出纸 | `POST /api/print {type:'layout', printerName:'POS-80'}` → `{"ok":true,"ms":1121,"printer":"POS-80","pages":1,"lines":5}` |
| 端到端断言 | `.verify/linked-devices-e2e.mjs` **65/65 PASS**（新增 16 项，含「残留 deviceIp 不得把 bridge 误判成网口」） |
| 全量验收 | `npm run verify:all` **7/7 PASS**，tsc 166 = 基线 |

### 四、 诚实边界（必须保留）

GDI 只能输出**排版好的整张样张**，**无法注入 ESC/POS 裸指令**：
绑定到本机桥的接口，其「切刀复位 / 进纸5mm / 蜂鸣」会被**明确拒绝**并说明原因，绝不假报成功。
需要切刀与走纸能力的场景，必须使用网口 / WiFi 机（经桥的 TCP RAW 通道下发裸字节）。

---

## 编号: DM-UR-2026-019
**模块名称**: 出单去向统一解析器与绑定/解绑交互 (Dispatch Target Resolver & Bind/Unbind)  
**决策来源**: 用户明确「我本身不绑定真机」+「视觉上必须有这些解绑、绑定的交互按钮与逻辑」  
**设计归档时间**: 2026-09-27  
**系统分类**: 出单路由架构 / 交互可达性  
**关联**: `PRD-PRT-2026-003` · 方案 `虚拟接口出单路由与接管流转-文字方案.md` · 前置 `DM-UR-2026-016/017/018`

### 一、 修复的两处**真实结构缺陷**（读代码确认，非推测）

| # | 缺陷 | 证据 |
| :-- | :--- | :--- |
| 1 | **手动按钮完全没有接管判定** | `runAction` 只把本卡 station 交给 `runNodeAction`，上下文里没有任何接管信息 → 接口被接管了，点「测试出单」照样查自己绑没绑设备，与总控卡的「被 X 接管中」自相矛盾 |
| 2 | **绑定/解绑全仓没有入口，且 `removeLinkedPrinter` 是死代码**（零调用者） | 一次误删就会留下悬空的 `boundDeviceId` → 表现为「卡片显示已绑定、点击却打不出去」 |

### 二、 交付：一个解析器 + 一个决策口 + 卡片上两个键

```
resolveDispatchTarget(stationId, {stations, devices, takeover})   ← 纯函数，手动与自动共用
  ① 接口不存在            → blocked(station-missing)
  ② 接口 == 接管总控自身   → device(via=self)      ← 承接方，不受自己接管
  ③ 接管关闭              → 自身有目标？device(via=self) : needs-decision
  ④ 接管开启（≠ 总控）    → 总控失联/离线/缺纸 → blocked；总控无目标 → needs-decision；否则 device(via=takeover)
```

- **`needs-decision` 时零网络请求** —— 未指定去向不试探、不乱打，转而弹三选一决策口
  （① 交给单机总控 ② 自主绑定真实设备 ③ 先不打印），选完①或②**自动重放**刚才那次测试出单。
- 卡片上「出单去向」药丸常驻：`接管机「X」`（琥珀）/ `本机「Y」`（翡翠）/ `未指定 ⚠`（**琥珀虚线**）/ `接管失联`（红）；
  未指定时给 `link 绑定设备`（白底工控蓝描边），已绑定时给 `link_off 解绑`（白底危险红描边）——**均非全黑按钮**。
- 设备选择用**毛玻璃 Popover**（`rounded-xl backdrop-blur-xl bg-white/92` + `p-1.5 z-50`），禁原生 `<select>`。

### 三、 四条铁规则（每条都有踩坑史）

1. **绑定即同步信道**：`boundDeviceId` + `connectionType` + `windowsPrinterName` 三者必须同时写。
   只写 `boundDeviceId`，`resolveChannel` 会用残留 `deviceIp` 兜底把本机桥误判成网口（已实测踩到）。
2. **解绑只断"去向"**：`stationType` / `categoriesHandled` / `name` **原样保留** ——
   否则用户解绑一次就丢掉品类配置，且极难恢复。
3. **解绑接管总控 ⇒ 接管自动解除**（同事务），不留"接管指向没有设备的接口"的半死状态。
4. **移除设备必过引用守卫**（`removeLinkedPrinterGuarded`），且断言要**双向**：
   被引用必须拒绝 **且** 无引用必须成功（防"一律拒绝"作弊式通过）。

### 四、 验收：42 项断言，`npm run verify:all` 第 8 道闸门

`.verify/dispatch-routing-e2e.mjs` 两段式：**纯逻辑 7 条短路规则 + 真 UI 全链路**，
`/api/print` 全程 fetch 打桩 —— 既验证"确实发出去了"，又**不消耗纸张**：

| 关键断言 | 实测 |
| :--- | :--- |
| 未指定去向点「测试出单」 | 弹决策口 + **打印请求数 0 → 0** |
| 卡片绑定 POS-80 | `boundDeviceId`/`connectionType=bridge`/`windowsPrinterName` 三字段同时落库 |
| 绑定后点「测试出单」 | 新增请求 1 次，`printerName = 'POS-80'` |
| 解绑后 | `boundDeviceId` 清空，**`stationType=grill` / `categoriesHandled=skewers` 原样保留** |
| 开启接管后点被接管卡片 | 新增请求 1 次，目标 = **总控绑定的 POS-80**；药丸显示「接管机「前台小票机」」 |
| 总控自身 | 去向 = 本机（**不自指**） |

### 五、 探针自身的一个坑（记录下来备复用）

`FuseButton` 是「按下 → 燃烧 → 归位」的动效键，熔断期间文案变成「出单中 (撤销)」，此时再点它等于**撤销**。
Headless 的虚拟时间下 `requestAnimationFrame` 不推进 → 熔断**永远烧不完** → 第二次点击必然找不到按钮。
**这是探针的时钟问题，不是产品缺陷**（真实浏览器 1.5s 烧完、2.35s 自动归位）；
探针内用产品自带的撤销语义显式复位即可（`resetFuse`）。

### 六、 顺手修的如实化

`PrinterCard` 正面右上角原为写死三分支 —— `pos` 卡片**无条件显示「BLE 5.2 低延迟总线」**，
而同一张卡左上角显示的是真实信道（如「本机打印桥 GDI」），**同卡自相矛盾**。
绑定本机桥的接口越来越多后这个谎会被直接看见，故改为显示 `printer.protocol`（真实信道）。








