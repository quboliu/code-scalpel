# 现状分析

## 当前 padding 体系

### Markdown 编辑器（修复后 commit `650176f`）

| 模式 | 容器 | 水平 padding | 行宽限制 |
| --- | --- | --- | --- |
| Live | `MarkdownLiveBody` → PlateContent | Tailwind `px-2` (8px) 写死在 `PLATE_STYLES` 常量 | `.things-fullwidth` → 100% |
| Split 右栏 | `MarkdownView (things)` | Tailwind `px-2` 写死在 className | `.things-fullwidth` → 100% |
| Read | `MarkdownView (things)` | Tailwind `px-2` 写死 | **没有 things-fullwidth**，外层 `mx-auto max-w-3xl` 768px 居中 |

### 其他编辑器

- `CsvEditor` text mode：`<MonacoEditor>`，padding 由 Monaco options 控制（当前未显式设，用默认）
- `CsvEditor` grid mode：`CsvGrid`，自定义表格 padding
- `DiagramEditor` source mode：`CodeEditorPanel` 包装 Monaco，padding 由 Monaco 自带
- `ImageViewer`：图片填充，无 padding 概念

## 当前 toolbar 结构

`SpaceToolbar.tsx`：

```text
┌────────────────────────────────────────────────────────────────────────┐
│ <breadcrumb path>     | <双栏 Live 阅读>     | <协作> 已保存 [保存] 大纲 │
└────────────────────────────────────────────────────────────────────────┘
```

接受 props：`path / fileKind / dirty / saving / mode / onSave / onModeChange / outlineOpen / onToggleOutline / collabEnabled / collabStatus / onToggleCollab`。

mode switcher 部分按 `fileKind` 分支显示不同按钮（markdown 三档、csv 两档、其他不显示）。

## SpaceShell 状态

`SpaceShell.tsx`：
- `markdownMode: 'split' | 'live' | 'read'` (default `'live'`)
- `csvMode: 'text' | 'grid'`
- `outlineOpen: boolean`
- `collabEnabled: boolean`

所有状态 useState 持有，没有持久化。

## 现有持久化代码参考

仓库内 `localStorage` 用法主要在 `web/app/src/lib/api.ts:x` 处存 token。没有现成的 "user preference" hook 可复用。

## 可用的 UI 组件

- `@radix-ui/react-popover` (^1.1.15) **已安装但未使用** —— 需要手动写 wrapper
- `@radix-ui/react-tooltip` 已安装并被 `tooltip.tsx` 包装
- 没有 Slider 组件 —— 用 native `<input type="range">`

## 与本次需求相关的接口

- 不动 API
- 不动数据库
- 仅前端 React state 重组

## 已知约束

- `'use client'` 标记必须保留（用了 React hooks）
- Next.js App Router 下 localStorage 在 SSR 时不可访问，需要 `useEffect` 包裹读取
- CSS variable 注入到祖先节点，子代继承
