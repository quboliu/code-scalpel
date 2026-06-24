# 需求分析：HuggingFace 风格全面 UI 重设计

## 需求背景

以 HuggingFace 的设计风格为主要参照，对整个前端进行全面的美观度重新设计。当前页面已有 HuggingFace 的基础元素（暖黄主色、渐变条），但在整体一致性、细节打磨、视觉层级上仍有不足。

## 目标

1. 全面统一 HuggingFace 风格：暖黄主色、柔和圆角、清爽白底、层次分明
2. 提升所有页面的视觉精致度和一致性
3. 改进组件库的视觉表现（按钮、卡片、输入框、Badge 等）
4. 优化导航栏、登录/注册、Landing 等核心页面
5. 保持所有功能不变

## 非目标

- 不改变后端 API
- 不改变路由结构
- 不新增/删除功能
- 不改变技术栈

## 涉及范围

### 设计系统层
- `globals.css` — 配色变量精调
- `tailwind.config.js` — 主题配置
- 所有 `components/ui/*.tsx` — 组件样式统一

### 页面层
- Landing Page（`/`）
- 登录/注册（`/login`、`/register`）
- 导航栏（`top-navbar.tsx`）
- Dashboard 布局（`(dashboard)/layout.tsx`）
- 项目列表（`/codesets`）
- 新建项目（`/codesets/new`）
- 任务管理（`/tasks` 及子页面）
- Graph DB（`/graph-db` 及子页面）
- 已改造的页面（codeset detail、graph、doc-templates）样式微调

## 验收标准

1. 整体视觉风格统一，符合 HuggingFace 审美
2. 配色、圆角、间距、字体一致
3. 编译无错误
4. 所有功能保持可用
