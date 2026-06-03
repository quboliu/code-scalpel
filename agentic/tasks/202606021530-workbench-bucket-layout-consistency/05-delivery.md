# 交付总结与闭环

## 任务目标

让 `/workbench/doc` 下共享 MyBucket 侧栏的高度 / x 位置与 `/workbench/draw` 一致，消除图文切换割裂感。

## 结论

根因不在 DocWorkbenchShell（任务原假设），而在 `immersive-mode.tsx` 的 `isFullWidthPath()`：draw 命中"全宽 immersive main"、doc 未命中走"默认 max-w-[1440px] + py-6 居中 main"，导致包裹整个 workbench 布局（含 MyBucket）的 dashboard `<main>` 在两路由下 class 不同，MyBucket 随之高度矮 40px、x 右移 62px、y 下移 24px。

## 变更

| 文件 | 变更 |
| --- | --- |
| `web/app/src/components/layout/immersive-mode.tsx` | `isFullWidthPath` 增加 `segments.includes('doc')`，doc 与 draw 共用全宽 immersive main |
| `web/app/src/components/doc-workbench/DocWorkbenchShell.tsx` | 根 div `h-[calc(100vh-3.5rem)]` → `flex h-full min-h-0 flex-1`，对齐 DrawShell 填充策略 |
| `web/app/src/app/(dashboard)/workbench/doc/page.tsx` | loading / empty 态 `h-[calc(100vh-3.5rem)]` → `h-full min-h-0 flex-1` |

## 闭环状态

代码侧已完成（已 commit 到 `fix/workbench-bucket-layout-consistency`）。

未闭环项：本机无前端构建环境，fix 后症状级验证（doc/draw MyBucket box 对齐、切换无跳位、doc 功能不退化）由主 agent 构建部署后复测。
