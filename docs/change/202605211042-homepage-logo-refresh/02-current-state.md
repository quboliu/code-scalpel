# 现状分析

## 文档信息

- Task ID: 202605211042-homepage-logo-refresh
- 日期: 2026-05-21

## 当前功能实现位置

- 首页: `web/app/src/app/page.tsx`
- 登录页: `web/app/src/app/login/page.tsx`
- 注册页: `web/app/src/app/register/page.tsx`
- 登录后工作区布局: `web/app/src/app/(dashboard)/layout.tsx`
- 顶栏: `web/app/src/components/layout/top-navbar.tsx`
- Logo 组件: `web/app/src/components/layout/logo.tsx`
- favicon: `web/app/public/favicon.svg`
- 中英文文案: `web/app/src/lib/i18n.tsx`

## Hugging Face 首页观察

已通过 Chromium 截图保存参考图：

- `docs/change/202605211042-homepage-logo-refresh/screenshots/huggingface-home.png`

观察到的设计要点：

- 顶栏轻量，左侧品牌 + 全局搜索，右侧是模型、数据集、Spaces、Docs、Pricing、登录注册等明确入口。
- 首屏不是传统分栏营销页，而是一个强视觉“产品状态面板”：左侧大标题和行动按钮，右侧展示真实平台内容筛选和模型列表。
- 整体留白充足，白底为主，深色只用于核心英雄展示面板。
- 首屏底部露出 Trending 内容，暗示页面可继续探索。
- 品牌图形亲和、有记忆点，但导航和内容都保持工程工具的效率感。

本项目不应直接复制其暗色英雄面板，而应借鉴“轻顶栏 + 明确品牌叙事 + 真实产品能力预览 + 下方内容露出”的结构。

## 当前 `/codesets` 观察

已保存两类截图：

- 未登录新会话访问 `/codesets`: `docs/change/202605211042-homepage-logo-refresh/screenshots/current-codesets.png`
- 注入管理员登录态后访问 `/codesets`: `docs/change/202605211042-homepage-logo-refresh/screenshots/current-codesets-authenticated.png`

关键发现：

- 未登录时 `/codesets` 会被 DashboardLayout 重定向到登录页，说明它本质是受保护工作区页面，不适合作为默认公开入口。
- 登录后 `/codesets` 是项目列表页，核心内容是项目卡片、搜索和新建代码集按钮。
- 当前顶栏左上角 Logo 的链接是 `/codesets`，用户点击品牌区域会回到项目列表，而不是产品首页。
- 登录成功后 `login/page.tsx` 跳转到 `/assistant`；注册成功后 `register/page.tsx` 跳转到 `/codesets`。这导致默认落点不统一，也弱化了首页存在感。

## 关键代码路径

### 顶栏 Logo

`web/app/src/components/layout/top-navbar.tsx`

- `Link href="/codesets"` 包裹 Logo 和 `Code Scalpel` 文本。
- 当前 Logo 外层使用 `bg-foreground text-background`，因此呈现黑底白色图形。

### 首页

`web/app/src/app/page.tsx`

- 已存在公开首页，但整体仍偏旧版 Hugging Face 风格。
- 首屏 CTA 主要是登录和注册，没有登录后用户的工作区入口。
- 首页 Logo 同样套在黑色容器中。

### 登录与注册跳转

`web/app/src/app/login/page.tsx`

- 登录成功后执行 `router.push('/assistant')`。

`web/app/src/app/register/page.tsx`

- 注册成功后执行 `router.push('/codesets')`。

### Logo 组件与 favicon

`web/app/src/components/layout/logo.tsx`

- 当前图形由手术刀、代码括号和图节点组成，依赖 `currentColor`。
- 在黑底容器中小尺寸显示时，细节较挤，气质偏硬。

`web/app/public/favicon.svg`

- 当前 favicon 是深灰底 + 黄色手术刀 / 括号，与用户提出的“不要黑黢黢”不一致。

## 数据流 / 调用链

用户打开根路径:

`/` → `app/page.tsx` → 可点击 `/login`、`/register`、未来应有 `/codesets`

登录:

`/login` → `useAuthStore.login()` → API `/auth/login` → localStorage 写入 token → 当前跳转 `/assistant`

注册:

`/register` → `useAuthStore.register()` → API `/auth/register` → localStorage 写入 token → 当前跳转 `/codesets`

工作区:

`/(dashboard)/layout.tsx` → `checkAuth()` → 未登录跳 `/login`，已登录渲染 `TopNavbar` 和子页面

## 已知问题

- 首页不是用户当前默认认知入口。
- Logo 点击行为与“回到首页”的品牌预期不一致。
- 登录 / 注册成功后的落点不一致。
- Logo 视觉过暗，且在小尺寸下不够高级清新。
- `/codesets` 是工作区列表页，不承担产品定位说明和全局入口组织。

## 可能受影响的上下游

- 受影响: 顶栏导航、首页、登录页、注册页、favicon、i18n。
- 不受影响: 后端 API、认证 token 格式、数据库、Worker、图谱分析、上传流程。
- 需要关注: 首页增加 `/codesets` 入口后，未登录用户点击会按现有逻辑进入登录页，这是可接受行为。
