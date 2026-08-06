# 02 现状分析

## 文档信息

- Task ID: 202606041346-code-file-browser-theme-grill
- 需求标题: Code File Browser 品牌化 IDE 视觉方案
- 日期: 2026-06-04
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `/codesets/[id]/files` 页面。
- 关键页面: `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx`
- 关键组件: `web/app/src/components/file-browser/monaco-viewer.tsx`
- 主题变量: `web/app/src/components/file-browser/constants.ts`
- 状态管理: `web/app/src/components/file-browser/use-file-browser-store.ts`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `monaco-viewer.tsx` | 动态加载 `@monaco-editor/react`，渲染代码内容 | 是 |
| `constants.ts` | Code File Browser light/dark CSS 变量 | 是 |
| `status-bar.tsx` | 底部状态栏 | 可能 |
| `activity-bar.tsx` / `tab-bar.tsx` / `breadcrumb-nav.tsx` | 文件浏览器外壳局部 UI | 可能 |
| `use-file-browser-store.ts` | 存储 `codeTheme`、`minimapEnabled` 等状态 | 视 minimap 策略而定 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
/codesets/[id]/files
  -> useFileBrowserStore 读取 codeTheme / minimapEnabled
  -> getThemeVars(codeTheme) 注入 --fb-* CSS 变量
  -> MonacoViewer 渲染 @monaco-editor/react Editor
  -> theme={theme === 'dark' ? 'vs-dark' : 'light'}
```

### 2.2 关键调用说明

- `codeTheme` 默认来自 `localStorage['files.code-theme']`，否则为 `light`。
- `toggleCodeTheme` 在 light/dark 间切换并写回 localStorage。
- `MonacoViewer` 当前只使用 Monaco 内置 `light` / `vs-dark`，没有自定义主题注册。
- `StatusBar` 当前使用 `--fb-bg-status`，light/dark 中都为 `#007acc`。

## 3. 当前实现机制

### 3.1 功能行为

- 文件树、标签栏、面包屑、代码区、状态栏组成 IDE 式阅读 surface。
- Monaco 只读，支持语法高亮、行号、折叠、minimap、跳转定义、查找引用上下文菜单。
- minimap 默认开启。

### 3.2 关键逻辑

- 文件语言由 `filenameToLanguage(fileName) || extToLanguage(extension)` 决定。
- target line 用 Monaco decorations 高亮。
- Go to Definition / Find All References 通过 Monaco action 注册。

### 3.3 已有保护/约束

- Monaco 使用 `next/dynamic` 禁用 SSR。
- `automaticLayout` 已开启。
- 其他 Monaco surface 各自直接使用 `theme="vs"` 或 Draw 自己的 `beforeMount` 语言注册。

## 4. 已知问题

- 内置 Monaco `light` 与外壳色阶不协调。
- 状态栏保留 VS Code 蓝，与 Code Scalpel 品牌冲突。
- light/dark 都未品牌化。
- minimap 在短文件或大空白场景下容易成为视觉噪音。
- 语法高亮偏默认 IDE 色，和低噪音工作台目标不完全一致。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Code File Browser only。

### 5.2 相关接口

- 无。

### 5.3 相关配置

- 无新增配置。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- Monaco Editor / `@monaco-editor/react`
- 全站基础品牌 token

### 6.2 下游影响

- 用户在 `/codesets/[id]/files` 中的代码阅读体验。
- 不应影响 Draw source、Skill editor、Markdown source editor。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 缺少 Code Scalpel 自定义 Monaco 主题和外壳色阶统一策略。
- 后续设计重点: 专属主题注册、外壳色阶、状态栏降噪、minimap 降噪、截图级验证。

