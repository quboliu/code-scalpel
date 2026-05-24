# 01 - 需求分析（S 级简化版）

- Task ID: 202605240027-workbench-layout-fix
- 日期：2026-05-24
- 任务级别：S 级（UI 布局两点修复）

## 需求

用户在浏览器 `/workbench/draw` 看到两个问题（见截图 `~/WorkSpace/DataVolume/pics/PixPin_2026-05-24_12-23-33.png`）：

1. **Tab 顶栏冗余**：workbench layout 加了一行 `Overview / Draw / Doc / Code` Tab，浪费垂直空间。`/workbench` 总览页已有 3 张卡片作为子模块入口，用户不需要在每个子页都看到 Tab。
2. **DrawShell 高度坍缩**：截图里 DrawShell 内容（AIChat 侧栏 + 画布）只占屏幕约一半，底部大片空白。引擎选择 + 画布工具栏挤在中间区域，编辑体验严重受损。

## 根因（已定位）

| 问题 | 根因 |
|---|---|
| Tab 顶栏冗余 | 上一任务 `202605232304` 设计阶段过度对齐 tack 模板，加了 4-Tab；用户反馈不必要 |
| DrawShell 高度坍缩 | `web/app/src/components/layout/immersive-mode.tsx` 的 `isFullWidthPath()` 函数只匹配 `files / graph / space / graph-db`，未包含 `draw`；导致 `/workbench/draw` 走默认 `mx-auto max-w-[1440px] overflow-auto`（非 flex），DrawShell 的 `flex-1 min-h-0` 失去 height 基准 → 坍缩到 children intrinsic 高度 |

## 修复

1. `immersive-mode.tsx` `isFullWidthPath` 的 segments.includes 列表加入 `'draw'`（与 `files / graph / space` 同列表风格）
2. `workbench/layout.tsx` 删除 Tab 顶栏 UI，保留透传容器（`<div className="flex h-full min-h-0 flex-1 flex-col">{children}</div>`），保证 height chain 不断
3. 顺手清理 `useI18n`、`Link`、`tabs`、`isTabActive`、`cn` 等不再用的 import

## 非目标

- 不改 DrawShell 内部任何布局
- 不改 `/workbench` 总览页（仍是 3 卡片入口）
- 不改 doc/code 占位页
- 不撤回 `workbench.tabOverview / tabDraw / tabDoc / tabCode` i18n 键（保留无害；未来若需要 Tab 还能用）

## 验收

- AC1: `/workbench/draw` 无 Tab 顶栏，DrawShell 撑满 `100vh - navbar - main-padding`
- AC2: `/workbench` 总览页仍有 3 张卡片入口，业务不变
- AC3: `/workbench/doc` `/workbench/code` 占位页仍能访问
- AC4: tsc 通过 / vitest 81+ 通过 / docker build + curl 5×200 + 2×404
- AC5: 用户浏览器实测 DrawShell 撑满 + 顶部 nav 下方无 Tab 行
