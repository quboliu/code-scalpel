# 交付总结与闭环

## 文档信息

- Task ID: `202604031000-file-browser-theme-fix`
- 日期: 2026-04-03

## 变更说明

### 改了什么

使用 CSS 自定义变量实现全局主题联动。在根容器上根据 `codeTheme` 注入 20+ 个 CSS 变量，所有组件中的硬编码深色值替换为 `var(--fb-*)` 引用。

### 方案

- `constants.ts` 新增 `darkThemeVars` / `lightThemeVars` 两套色值映射
- `page.tsx` 根容器通过 `style` 注入 CSS 变量
- 15 个组件文件中 100+ 处硬编码颜色替换为 CSS 变量引用
- 语义色值（文件图标颜色、符号类型颜色等）保持不变

### 改动文件

| 文件 | 说明 |
|------|------|
| `constants.ts` | 新增 darkThemeVars/lightThemeVars/getThemeVars |
| `page.tsx` | 注入 CSS 变量 + 替换硬编码色值 |
| `tab-bar.tsx` | 替换硬编码色值 |
| `activity-bar.tsx` | 替换硬编码色值 |
| `status-bar.tsx` | 替换硬编码色值 |
| `file-tree.tsx` | 替换硬编码色值 |
| `file-tree-item.tsx` | 替换硬编码色值 |
| `breadcrumb-nav.tsx` | 替换硬编码色值 |
| `symbol-outline.tsx` | 替换硬编码色值 |
| `search-panel.tsx` | 替换硬编码色值 |
| `references-panel.tsx` | 替换硬编码色值 |
| `command-palette.tsx` | 替换硬编码色值 |
| `monaco-viewer.tsx` | 替换硬编码色值 |
| `analysis-view.tsx` | 替换硬编码色值 |
| `node-table.tsx` | 替换硬编码色值 |
| `edge-table.tsx` | 替换硬编码色值 |
| `file-graph-view.tsx` | 替换 Tailwind 类色值，保留 G6 渲染色值 |

## 闭环验收

| 需求项 | 完成状态 |
|--------|----------|
| CSS 变量定义 (dark/light) | ✅ |
| 根容器注入变量 | ✅ |
| 15 个组件颜色替换 | ✅ |
| npm run build 通过 | ✅ |
| 语义色值保留不变 | ✅ |

### 已知限制

- Activity Bar 浅色主题下仍为深色（与 VS Code 默认行为一致）
- G6 图谱渲染色值未随主题变化（G6 不支持 CSS 变量）
