# 云端清理清单 · WASTE MASTER（烧烤损耗管理系统）

> 目标环境：腾讯云开发 CloudBase `tc100-d9gz0e2ko5929e360`（华东·上海，体验版）
> 生成时间：2026-09-27 · 配套本地清除已完成

---

## 🚨 动手前必读：这是共用环境

`tc100-d9gz0e2ko5929e360` **不是**烧烤系统独占的环境，它同时承载你正在运行的另一个项目：

| 归属 | 云端资产 | 本次是否可动 |
|---|---|---|
| 🟢 **Urban Radar**（工作区 `D:\New folder (2)\New folder`，线上运行中） | 应用 `urban-radar`、静态托管桶 `529f-static-tc100-d9gz0e2ko5929e360-1445454244`、站点 `tc100-...tcloudbaseapp.com` | ❌ **绝对不能删** |
| 🔴 **烧烤损耗管理系统**（本次粉碎目标） | Web 应用 `waste-master`、12~13 个 `wm_` 集合、6 个 `wm_*` 云函数、站点 `waste-master-tc100-....webapps.tcloudbase.com` | ✅ 可删 |

**绝对不要删除整个环境（环境级删除）** —— 那会连 Urban Radar 一起打死。

**执行原则：只按 `wm_` 前缀与 `waste-master` 名称精确摘除，逐项核对，不做批量全选。**

---

## ⚠️ 另一个必须先知道的事实

本地源码 `D:\样式\remix-烧烤损耗管理系统` 与桌面两个源码 zip **已于本次清除中删除**，且该项目无 git 版本库。

这意味着：**云端这份部署现在是该系统的唯一残留副本。一旦按本清单删完，系统将不存在任何可恢复来源。**

如果还需要留退路，请在动手前先做一件事（二选一）：
- 在 CloudBase 控制台把 `waste-master` webapp 的 dist 版本下载下来；
- 或先把 `wm_` 集合逐个导出为 JSON 备份。

确认不需要退路，再继续往下执行。

---

## 执行顺序（顺序不可颠倒）

### 第 1 步 · 先停定时触发器 🔴 最关键

`wm_dailyReport` 配置了**每日 00:05 定时日结**。若不先停它，你在第 3 步删掉的集合会被它重新写入或持续报错。

1. 控制台 → 云开发 → 环境 `tc100-d9gz0e2ko5929e360` → 云函数 → `wm_dailyReport`
2. 进入「触发器」页，**删除全部定时触发器**
3. 确认触发器列表为空

> 顺序理由：入口未关就删数据，等于边放水边拖地。

### 第 2 步 · 下架公网入口

1. **Web 应用**：控制台 → Web 应用（或静态托管）→ 找到 `waste-master` → 删除该应用
   - ⚠️ 列表里可能同时出现 `urban-radar`，**只勾 `waste-master`**
2. **访问域名**：删除 `waste-master-tc100-d9gz0e2ko5929e360.webapps.tcloudbase.com`
3. **安全域名 / 白名单**：若 Web 应用配置里加过该项目专用域名，一并移除

### 第 3 步 · 删除 `wm_` 前缀集合

控制台 → 数据库 → 按 **`wm_` 前缀**逐一删除。README 记载了 12 个，实际列出的是 13 个（文档自身有出入），**以控制台实际列表为准，不要照抄名单**：

```
wm_materials          wm_sales             wm_loss
wm_processing         wm_inventory         wm_purchase
wm_craft              wm_audit             wm_employees
wm_stores             wm_daily_reports
wm_craft_standards    wm_craft_audit
```

**逐个核对前缀确实是 `wm_` 再删。** 遇到底部有「清空集合」与「删除集合」两个选项时，选**删除集合**（清空只删文档、留空集合）。

### 第 4 步 · 删除 6 个云函数

```
wm_authwrite   wm_craft_api   wm_dailyReport
wm_guard       wm_seed        wm_stats
```

同时清理它们的 **HTTP 访问路径**与**剩余触发器**（第 1 步只处理了 `wm_dailyReport`，其余函数可能也挂了触发路径）。

### 第 5 步 · 收尾（谨慎）

| 项 | 动作 | 风险 |
|---|---|---|
| 匿名登录授权 | 确认 Urban Radar 是否依赖；**依赖就保留** | 🟡 环境级开关，可能是共用的 |
| 云存储 `wm` 目录 | 若存在该项目上传的素材目录，可删 | 🟢 低 |
| 环境变量 | 删除仅该项目使用的变量 | 🟡 先确认键名不与其他项目重名 |

---

## 清除后自证清单

- [ ] `wm_dailyReport` 触发器列表为空
- [ ] Web 应用列表中已无 `waste-master`，`urban-radar` 仍在
- [ ] 数据库列表中已无任何 `wm_` 前缀集合
- [ ] 云函数列表中已无任何 `wm_` 前缀函数
- [ ] 浏览器打开 `https://waste-master-tc100-d9gz0e2ko5929e360.webapps.tcloudbase.com` → 应返回 404 / 应用不存在
- [ ] 浏览器打开 `https://tc100-d9gz0e2ko5929e360-1445454244.tcloudbaseapp.com` → **Urban Radar 仍正常渲染**（回归验证，别把自家站点删了）
- [ ] 次日 00:05 后复查：`wm_` 集合未被重建

---

## 附：为何我无法代你执行云端删除

- 本机**未安装** CloudBase CLI（`tcb` / `cloudbase` 均不存在）
- 工作区内**不存在** `.env` 真实凭证文件（仅有 `.env.example` 模板）
- 该项目目录内也只有一个 `.env.example` 模板

因此云端只能在腾讯云控制台手工执行，或由你先提供有效凭证与 CLI 安装授权后再自动化。
