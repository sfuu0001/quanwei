# Urban Radar 流动餐车 — AI 开发导航(GEMINI.md)

> 本文件是给 Gemini CLI 的精简上下文。**规则:每次任务只读需求相关的文件,禁止全量扫描;小步修改,禁止重写整个大文件。**

## 项目一句话
Urban Radar 流动餐车 GPS 极速专送平台:食客 / 商家 / 骑手 / 平台四端一体的 React SPA。

## 技术栈(版本锚点,禁止降级写法)
- React **19** + TypeScript 5.8(函数组件 + Hooks,无 class 组件)
- Vite **6**(构建),Tailwind **CSS 4**(via @tailwindcss/vite 插件,无 tailwind.config.js)
- @cloudbase/js-sdk 3.x(腾讯云开发,环境 tc100-d9gz0e2ko5929e360)
- @amap/amap-jsapi-loader(高德地图,Key 在 cloudbaserc.json,客户端公开属设计如此)
- @google/genai(Gemini 能力)、motion(动画)、lucide-react(图标)、qrcode

## 目录地图
```
src/
  App.tsx            # 根组件:角色路由(customer/merchant/rider/platform)+ 全局弹层
  components/
    (根级)           # 食客端:CartDrawer/CheckoutPageView/TrackingRadarMap/CartPageView 等
    merchant/        # 商户端(最大板块):MerchantSystemView 为侧栏入口,MerchantOrders/TablesV2/MaterialView...
    chat/            # 协同消息:SynergyChatRoomView(240KB,慎动)/UnifiedOmniChatModal...
    rider/           # 骑手端
    platform/        # 平台端:DigitalTwinCommandCockpit
    table/ user/ ui/ preview/ tracking/
  utils/             # 引擎层:cloudbase.ts(云函数/DB 封装)、routerPatch.ts(SPA 深链)、各 *Engine.ts
  context/ data/ design-tokens/ hooks/ types/
```

## 铁律
1. **大文件**:SynergyChatRoomView(240KB)/App.tsx(172KB)/MaterialView(172KB)——只做局部 Edit,禁止整文件重写。
2. **设计令牌**:菜品沽清用 CONSOLE 层(consoleTokens),叫号取餐用 RAD OPS(rad-*),禁止硬编码 hex。
3. **持久化键**:localStorage `obsidian_dish_availability_overrides` / `obsidian_dish_channel_overrides` / `obsidian_queue_tickets` / `obsidian_merchant_auth`(role 必须合法 StaffRole)。
4. **演示值**:短信验证码固定 888888;RBAC 提权授权码 8888;开发者模式快捷键 Ctrl+Shift+D。
5. **SPA 深链**:路由由 src/utils/routerPatch.ts 接管(路径/哈希/查询参数三协议),新增页面需接入它,不要引入 react-router。
6. **改完必验**:`npx vite build --base=/` 通过才算完成(项目 build 不跑 tsc;App.tsx 有 5 处预存类型错误属已知)。

## 常用命令
```bash
npm run dev                    # 开发服务器 0.0.0.0:3000(占用时自动 3001)
npx vite build --base=/        # 根路径构建 → dist-local(本地/云部署用)
npx vite build --base=/urban-radar-food-truck/   # GH Pages 构建用
npm run deploy:cos             # 构建并上传腾讯云 COS(需 .env 凭证)
```

## 详细文档索引(按需再读,勿全量加载)
| 文档 | 内容 |
|---|---|
| AGENTS.md | 云服务配置、部署流水线、权限设计备忘 |
| TABLE-QR-LINK-ORDERING-SYSTEM-SPEC.md | 桌台扫码点餐系统规格 |
| TABLE-UI-LAYER-DESIGN-SPEC.md | 桌台 UI 分层设计 |
| AUTH-GATE-UI-SPEC.md | 登录门控 UI 规格 |
| CROSS-DEVICE-REALTIME-CHANNEL-DECISION.md | 跨设备实时通道选型 |
| MEMBER-PARAM-CONSOLE-DESIGN-CONSTRAINTS.md | 会员参数控制台约束 |
| PENETRATION-GRADE-DATA-GOVERNANCE-SPEC.md | 数据治理规范 |
