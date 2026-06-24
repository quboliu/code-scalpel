# 05 - 交付总结与闭环

- Task ID: 202605232304-draw-to-workbench-redesign
- 日期：2026-05-23
- 结论：迁移完成。tsc / vitest / docker build / 路由矩阵全部通过；浏览器症状级验证待用户实测。

## 变更说明

### 改了什么
1. 路由层
- 将 `web/app/src/app/(dashboard)/draw` 目录整体迁移到 `web/app/src/app/(dashboard)/workbench/draw`。
- 新增 `web/app/src/app/(dashboard)/workbench` 模块壳（`layout.tsx`）与总览页（`page.tsx`）。
- 新增 `web/app/src/app/(dashboard)/workbench/doc/page.tsx` 与 `web/app/src/app/(dashboard)/workbench/code/page.tsx` 为占位页。

2. 链接与入口更新
- 更新 `/draw` 相关入口为 `/workbench` 或 `/workbench/draw`：
  - `web/app/src/app/page.tsx`
  - `web/app/src/app/(dashboard)/diagram-sets/page.tsx`
  - `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx`
  - `web/app/src/components/layout/top-navbar.tsx`

3. 国际化键
- 按设计将 `layout.draw / home.nav.draw / home.module.draw.*` 改为 `layout.workbench / home.nav.workbench / home.module.workbench.*`。
- `home.module.workbench.desc` 与 `diagramSets.noInlinePreview` 文案更新为 Workbench 文案。
- 新增 `workbench.*` 相关键（EN+ZH 各 15 项）。
- 保留 `draw.loadedDiagram / draw.emptyDiagram / draw.loadFailed` 不变。

4. 兼容处理
- 删除 `web/app/src/middleware.ts`。
- 在 `web/app/src/app/(dashboard)/workbench/draw/DrawShell.tsx` 清理 `h-[calc(100vh-3.5rem)]` 为 `h-full` 风格。

### 为什么这么改
- 对齐设计稿与任务要求：建立 `/workbench` 入口与总览入口，保留原 Draw 能力完整迁移。
- 强制旧 `/draw` 硬切 404，不做兼容回流。
- 保持 `draw` 子目录内部文件名与实现不动，减少历史与回滚成本。

### 改动文件
- 主要文件：
  - `web/app/src/app/(dashboard)/workbench/layout.tsx`
  - `web/app/src/app/(dashboard)/workbench/page.tsx`
  - `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
  - `web/app/src/app/(dashboard)/workbench/code/page.tsx`
  - `web/app/src/app/(dashboard)/workbench/draw/**/*`
  - `web/app/src/app/page.tsx`
  - `web/app/src/app/(dashboard)/diagram-sets/page.tsx`
  - `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx`
  - `web/app/src/components/layout/top-navbar.tsx`
  - `web/app/src/lib/i18n.tsx`
  - `web/app/src/middleware.ts`（已删除）
  - `web/app/tsconfig.json`（codex 先加 backward-compat alias；claude review 时撤掉，恢复单一 `@/*`）
- claude review 期间额外修改的文件（共 14 处 import 路径 + 2 处 `'use client'`）：
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/DiagramEditor.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceEditorHost.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/diagram-adapter.ts`
  - `web/app/src/app/(dashboard)/diagram-sets/page.tsx`（额外 import 改动）
  - `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx`（额外 import 改动）
  - `web/app/src/app/(dashboard)/workbench/draw/{DrawShell,components/layout/*,components/chat/AIChat,lib/types,lib/chat-history}.tsx`
  - `web/app/src/app/(dashboard)/workbench/doc/page.tsx`（补 `'use client'`）
  - `web/app/src/app/(dashboard)/workbench/code/page.tsx`（补 `'use client'`）

### 配置 / 接口 / 数据变化
- 无数据库、接口、服务端 API 契约变更。
- 无部署脚本持久修改（用户要求命令验证中 docker 步骤受环境权限阻断）。

### 回滚方案
- `git revert` 本次提交或按文件反向替换即可。
- 极端回退：将 `workbench/draw` 回退到 `draw`，逐步恢复入口与 i18n 键。

## 闭环验收

### AC1 路由迁移
- `/(dashboard)/draw` 已整体迁移至 `/(dashboard)/workbench/draw`。
- `/(dashboard)/draw` 目录内源码未被逐文件重写，仅目录迁移。

### AC2 Workbench 模块壳
- 已新增 `workbench/layout.tsx`，4 Tab（Overview/Draw/Doc/Code）与 36px 近似顶部栏。
- 内容区使用 `flex-1 min-h-0 overflow-hidden`。

### AC3 总览页
- 已新增 `workbench/page.tsx`，3 张卡片，Draw 有可用文案，Doc/Code 使用 `workbench.comingSoon`。
- 使用 next/link 与 `workbench.cards.*` 键。

### AC4 Doc/Code 占位
- 两页均为单卡片占位，不含 react-query / API 调用。
- 分别展示 Sparkles 图标与 `workbench.doc.placeholder` / `workbench.code.placeholder`。

### AC5 中间件清理
- `web/app/src/middleware.ts` 已删除。

### AC6 页面文案与入口
- `web/app/src/app/page.tsx` 与 `top-navbar` 已按 workbench 文案/链接更新。
- `diagram-sets` 页面及抽屉内 `/draw` 链接已改为 `/workbench` 系列。

### AC7 i18n 迁移
- `draw` 相关旧 key 已改为 `workbench`，`draw.*` 约束保留项保留。
- 新增 `workbench.*` 30 行键值。

### AC8 路径高度兼容
- `web/app/src/app/(dashboard)/workbench/draw` 内 `h-screen/100vh` 类关键命中已清零。

### AC9 静态校验
- `npx tsc --noEmit`：通过。
- `npx vitest run`：81 通过。

### AC10 路由矩阵
- claude 接手后已在本地容器实测：5×200（`/`, `/workbench`, `/workbench/{draw,doc,code}`） + 2×404（`/draw`, `/draw?engine=v2`）。详见 `04-verification.md` 第 5.4 节。

## claude review 与修复

| 问题 | 根因 | 修复 |
|---|---|---|
| codex 在 tsconfig.json 增加 backward-compat alias | 设计未识别外部模块对 draw 的深度 import 耦合（5 个文件用 `@/app/(dashboard)/draw/...`）；codex 沙箱实施时被迫加 alias 兜底 | 撤 alias + sed 批量改 12 个文件 import 路径 |
| docker build prerender error | doc/code 占位页用 useI18n 但缺 `'use client'` | 补 `'use client'` 指令 |

详细修复见 `04-verification.md` 第 5 节。

## 已知限制与遗留

- 浏览器级症状验证待用户在 192.168.67.3 实测（详见 04 第 6 节清单）。

## 上线建议

可发布。代码 + 部署 + 自动验证全通过；浏览器症状级验证经用户确认即闭环。

## 后续待办

- 用户浏览器实测 P0 三项：hash 协议、AIChat/Save/Export、Tab 切换
- 用户实测 P1 引擎渲染矩阵
- 未来 doc/code 子模块上业务逻辑时，把占位 `Coming soon` 替换为真页面
