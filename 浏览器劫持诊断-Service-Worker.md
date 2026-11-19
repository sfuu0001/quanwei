# 浏览器劫持诊断 · 为什么本地删干净了，`localhost:3000` 还能看到烧烤系统

> 诊断时间：2026-09-27
> 现象：本地源码、备份已全部粉碎清除，但浏览器打开 `http://localhost:3000/` 仍然显示烧烤损耗管理系统
> 用户描述：「浏览器的被代理/转发到了云端环境，端口被污染」

---

## 一、结论

**不是网络代理，也不是云端转发。是 Service Worker 劫持。**

烧烤损耗管理系统当年在 `http://localhost:3000` 这个**来源（origin）**上注册过一个
**`http://localhost:3000/sw.js`**，它至今仍活在 **Edge 的 Default 配置文件**里。
Service Worker 会**抢在本地服务器前面拦截导航请求**，直接把缓存中的应用外壳返回给浏览器——
所以本地文件删得再干净，浏览器照样显示旧系统。

**「端口被污染」这个判断方向是对的，但污染源不在端口、不在代理，而在浏览器的 Service Worker 层。**

---

## 二、证据链

### 2.1 已排除「网络代理 / 云端转发」

| 检查项 | 结果 | 判定 |
|---|---|---|
| `hosts` 文件 | 无任何 `localhost` / `127.0.0.1` 映射行 | ✅ 无劫持 |
| WinHTTP 代理 | `Direct access (no proxy server)` | ✅ 直连 |
| 组策略代理 | 空 | ✅ 无 |
| WinINET 代理 | `127.0.0.1:7897`，但 `ProxyOverride` 含 `localhost;127.*;<local>` | ✅ 本机地址**已在绕过名单内** |
| 绕过代理直连 3000（`-NoProxy`） | 与走代理返回**完全一致** | ✅ 代理未介入 |
| 3000 返回内容比对 | = 本地 `index.html` + **255 字节** Vite 注入（`@vite/client`、`@react-refresh`） | ✅ 是本地 Vite dev server |
| 返回内容是否含云端域名 | **无任何** `tcloudbaseapp` / `cloudbase` 引用 | ✅ 非云端下发页面 |

### 2.2 锁定的真凶

在 Edge 的 Service Worker 注册库（LevelDB）中直接读到明文记录：

```
a://localhost:3000/sw.js        ← 注册的脚本
http://localhost:3000/          ← 注册来源与作用域
box-9c191d2f...                 ← 配套 CacheStorage 桶
```

该 CacheStorage（`97999faa5d6050de6bffcb0ba574f502b068575b\...`）内有 **13+ 个缓存文件**含以下特征串：

```
WASTE MASTER   ·   损耗管理   ·   wm_materials   ·   bbq_loss_mgmt
```

—— 来源、脚本、缓存内容三者全部对上，确认这就是烧烤损耗管理系统的 Service Worker。

---

## 三、污染清单（按浏览器配置文件实测）

| 浏览器 | 配置文件 | Service Worker<br>`localhost:3000` | `bbq_loss_mgmt`<br>localStorage | IndexedDB 来源 |
|---|---|---|---|---|
| **Edge** | **Default** | 🔴 **是（真凶）** | 🔴 是 | `http_localhost_3000` 🔴<br>`https_waste-master-tc100-....webapps.tcloudbase.com` 🔴 |
| Chrome | Default | ✅ 否 | 🔴 是 | — |
| Chrome | Profile 1 | ✅ 否 | 🔴 是 | — |
| Chrome | Profile 4 | ✅ 否 | 🔴 是 | — |
| Chrome | Profile 5 | ✅ 否 | 🔴 是 | `http_localhost_3001` |
| Chrome | Profile 9 | ✅ 否 | ✅ 否 | — |

> Edge Default 另存有其他本地来源：`localhost:3001/3100/8080/8090/8888`。

### 🚨 同库里还躺着 Urban Radar 的线上来源——**不要误伤**

```
https_urban-radar-tc100-d9gz0e2ko5929e360.webapps.tcloudbase.com   ← Urban Radar 线上
https_tc100-d9gz0e2ko5929e360-1445454244.tcloudbaseapp.com         ← Urban Radar 静态托管
```

这两个属于你**正在运行**的 Urban Radar，清站点数据会登出云端会话、清掉它的缓存。
**只清 `localhost:3000` 与 `waste-master-*`，别碰这两个。**

---

## 四、解法（三选一，推荐 A）

### 方案 A · 控制台片段（最通用，任何来源都能用）

1. 打开目标地址（先做 `http://localhost:3000/`），按 **F12** 开 DevTools → **Console**
2. 整段粘贴回车：

```js
(async () => {
  const out = [];
  const regs = await navigator.serviceWorker.getRegistrations();
  for (const r of regs) out.push('SW ' + (await r.unregister() ? '已卸载' : '卸载失败') + ' :: ' + ((r.active && r.active.scriptURL) || r.scope));

  for (const k of await caches.keys()) out.push('缓存 ' + (await caches.delete(k) ? '已删' : '失败') + ' :: ' + k);

  if (indexedDB.databases) {
    for (const d of await indexedDB.databases()) {
      if (!d.name) continue;
      await new Promise(res => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = () => res(); });
      out.push('IDB 已删 :: ' + d.name);
    }
  }

  const lk = Object.keys(localStorage); lk.forEach(k => localStorage.removeItem(k));
  const sk = Object.keys(sessionStorage); sk.forEach(k => sessionStorage.removeItem(k));
  out.push('Web Storage 已清空 :: localStorage ' + lk.length + ' 键 / sessionStorage ' + sk.length + ' 键');

  console.log('%c来源粉碎完成 :: ' + location.origin, 'color:#0F7B4F;font-weight:700');
  console.log(out.join('\n'));
  console.log('现在关闭该来源所有标签页，重新打开，再按 Ctrl+Shift+R。');
})();
```

> 💡 即使页面被旧 SW 抢先渲染，控制台依然运行在该来源上，片段照样有效。

### 方案 B · 浏览器设置界面（不用敲代码）

1. 地址栏输入 `edge://settings/content/all`（Chrome 用 `chrome://settings/content/all`）
2. 搜索框输入 `localhost`
3. 找到 **`localhost:3000`** → 点删除
4. 再搜 `waste-master` → 删除对应条目

DevTools 路线同理：F12 → **Application** → **Service Workers** → 勾选 **Bypass for network** → 点 **Unregister**；
再到 **Application → Storage → Clear site data** 全选清除。

### 方案 C · 来源粉碎台页面（本仓库交付物）

```bash
# 1) 先停掉占用 3000 的服务（通常是 Urban Radar 的 npm run dev）
# 2) 启动来源粉碎台
node purge-origin-server.mjs
# 3) 浏览器打开 http://localhost:3000/ → 点「⚡ 一键全部清除」
```

该页面会自动扫描并列出该来源下的 Service Worker / 缓存 / IndexedDB / 存储，并内置
**Urban Radar 来源防误伤护栏**——若检测到当前是 Urban Radar 线上资产，会直接禁用全部清除按钮。

---

## 五、清除后必做（否则等于没做）

1. **关闭该来源的所有标签页。** Service Worker 会继续控制已打开的页面，不关标签页 = 没卸载。
2. 重新打开 `http://localhost:3000/`，按 **Ctrl+Shift+R** 强制刷新。
3. 验收标准：
   - 旧的烧烤系统界面**不再出现**；
   - 若此时没有本地服务器在跑，应当是**连接被拒绝**——这才是「真的干净了」。
4. 别忘了 Chrome 的 **Default / Profile 1 / Profile 4 / Profile 5** 四个配置文件同样有 `bbq_loss_mgmt` 残留，
   逐个切过去用方案 A 清一遍。

---

## 六、与云端层的关系

清掉浏览器劫持后，还有一个**独立**的去处：

```
https://waste-master-tc100-d9gz0e2ko5929e360.webapps.tcloudbase.com
```

Edge Default 里存有这个来源的 IndexedDB。它属于**云端部署**，不受本地删除影响，
必须按 `云端清理清单-waste-master.md` 在腾讯云控制台删除，之后再按方案 A 清掉浏览器侧残留。

**这次的现象证明了一件事**：本地粉碎再彻底，只要 Service Worker 还在，
浏览器就会继续「上演」一个已经不存在的系统。
