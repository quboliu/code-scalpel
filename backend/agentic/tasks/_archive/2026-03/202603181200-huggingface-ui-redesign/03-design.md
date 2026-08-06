# 方案设计：HuggingFace 风格全面 UI 重设计

## HuggingFace 设计系统核心要素

### 配色
- **主色**：暖黄 `#FFD21E`（HuggingFace 品牌黄）
- **背景**：纯白 `#FFFFFF`
- **前景**：深灰 `#1B1B1B`
- **次要文字**：中灰 `#6B7280`
- **弱文字**：浅灰 `#9CA3AF`
- **边框**：极浅灰 `#E5E7EB`
- **卡片背景**：白色带微弱阴影
- **成功**：翠绿 `#10B981`
- **错误**：红色 `#EF4444`
- **警告**：橙色 `#F59E0B`

### 圆角
- 按钮/输入框：`0.5rem` (8px)
- 卡片：`0.75rem` (12px)
- Badge/Pill：`9999px` (full round)
- 大容器：`1rem` (16px)

### 阴影
- 卡片：`0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)`
- 悬浮：`0 4px 12px rgba(0,0,0,0.1)`
- 导航栏：`0 1px 0 rgba(0,0,0,0.06)`

### 字体
- 正文：Inter（保留）
- 代码：改用 Source Code Pro 或保留 Maple Mono
- 基础字号：15px
- 行高：1.6

### 组件风格
- 按钮：暖黄主按钮、圆角 8px、hover 略深
- 卡片：白底、浅边框、微阴影、hover 提升
- 输入框：浅灰边框、focus 黄色 ring
- Badge：pill 形、柔和配色
- 导航：sticky、白底、底部细线分隔

## 实施分层

### 第 1 层：设计系统基础
1. `globals.css` — 精调 CSS 变量
2. `tailwind.config.js` — 更新主题
3. `button.tsx` — 按钮样式
4. `card.tsx` — 卡片样式
5. `badge.tsx` — 徽章样式
6. `input.tsx`、`select.tsx`、`textarea.tsx` — 表单样式

### 第 2 层：全局布局
7. `top-navbar.tsx` — 导航栏
8. `(dashboard)/layout.tsx` — Dashboard 布局
9. `logo.tsx` — Logo 调整

### 第 3 层：核心页面
10. `page.tsx` — Landing Page
11. `login/page.tsx` — 登录
12. `register/page.tsx` — 注册
13. `codesets/page.tsx` — 项目列表
14. `codesets/new/page.tsx` — 新建项目
15. `tasks/` — 任务管理页面
16. `graph-db/` — Graph DB 页面

### 第 4 层：已改造页面微调
17. 已改造的 codeset detail、graph、doc-templates 页面适配新设计系统

## 回滚方案

在独立分支 `feat/ui-huggingface-redesign` 上开发，回滚只需切回 main 分支。
