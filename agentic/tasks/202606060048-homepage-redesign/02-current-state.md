# 02 现状分析

## 文档信息

- Task ID: 202606060048-homepage-redesign
- 需求标题: 首页重设计前端复刻与部署 (v2 Surgical Atlas)
- 日期: 2026-06-06
- 负责人: Antigravity

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/page.tsx`
- 关键服务: 前端 Next.js 路由与逻辑。
- 关键页面: `web/app/src/app/page.tsx`
- 配置位置: `web/app/tailwind.config.js` (Tailwind 配置文件)。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/page.tsx` | 首页入口，包含旧的板块实现 | 是，需要修改为引入并渲染 v2 新版组件 |
| `web/app/src/components/layout/top-navbar.tsx` | 系统公共顶部导航条 | 否，为保证原样性，我们在首页自定义专属的 v2 精准导航条，不破坏公共组件 |
| `web/app/src/components/home-v2/*` | v2 新版首页的拆分组件目录 | 是，属于新增组件 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
浏览器用户访问 / 路由
  -> Next.js 匹配 src/app/page.tsx
  -> 渲染 HomePage 组件
  -> 读取 i18n 多语言和 Auth 状态
  -> 渲染页面内容
```

### 2.2 关键调用说明

- 目前首页依赖 `useI18n()` 来进行国际化词条渲染，并且使用 `useAuthStore()` 检测用户登录态。在新版首页中，我们将继续保持该逻辑以支持“Analyze a repository”等按钮在登录/未登录下的行为。

## 3. 当前实现机制

### 3.1 功能行为

- 旧首页使用 `lucide-react` 图标和普通的卡片网格，展示系统四大模块：Codesets, Graph sets, Tack, Workbench。
- 包含一个简单的 CSS 动态线条连线背景，以及设计宣言板块。

### 3.2 关键逻辑

- 使用 `useAuthStore` 控制 CTA 按钮是跳转到登录还是跳转到 Codesets 列表工作区。

### 3.3 已有保护/约束

- 保留 `/brand-icon.png` 品牌标识。

## 4. 已知问题

- 旧首页风格扁平普通，没有形成“代码手术刀”的精细工业美学，急需替换为 Surgical Atlas 重磅设计。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `web/app/src/app/page.tsx`

### 5.2 相关接口

- 无。

### 5.3 相关配置

- 字体：`Geist` / `Inter` 已通过项目集成支持。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- 依赖 `next/link` 导航，`lucide-react` 图标。

### 6.2 下游影响

- 本页改动仅影响主域名根路由 `/` 的落地展示，不影响任何实际的编辑工作区（如 `/workbench`、`/codesets`）的功能逻辑。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，急需替换。
- 主要缺口: 需要用全新的 React 组件高保真地实现 v2 规范的 4 张设计图内容。
- 后续设计重点: 
  1. 使用 React 组件结构将四大分镜高保真地写出来。
  2. 精确运用 CSS Grid/Flexbox, Tailwind 配置的发丝边框颜色 `#E6E7E3`、基底颜色 `#FBFCFB` / `#F6F7F5`，以及猩红彩色爆发 `#FF3B47` 和蓝绿连接线 `#12B886`。
  3. 通过 SVG + CSS 3D 变换等方式优雅还原代码解剖图（AST/调用/数据流）的三维层级堆叠感。
  4. 实现 Subway 风格的代码图谱浏览器，让节点呈现整齐划一的正交线连接。
