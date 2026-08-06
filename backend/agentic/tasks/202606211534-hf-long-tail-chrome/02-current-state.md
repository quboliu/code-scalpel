# 02 现状分析

## 文档信息

- Task ID: 202606211534-hf-long-tail-chrome
- 需求标题: Code Scalpel 长尾页面 HF chrome 轻量统一
- 日期: 2026-06-21
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: Next.js App Router `web/app/src/app/(dashboard)/...`
- 关键服务: 现有 `api.*` 客户端、React Query、SSE `api.agent.stream`
- 关键页面:
  - `workbench/page.tsx`
  - `workbench/code/page.tsx`
  - `workbench/doc/page.tsx`
  - `workbench/draw/page.tsx` 与同目录 `DrawShell`/layout 组件
  - `codesets/[id]/runs/[runId]/page.tsx`
  - `codesets/[id]/artifacts/[artifactId]/page.tsx`
  - `codesets/[id]/agent/decks/page.tsx`
  - `codesets/[id]/agent/run/[slug]/page.tsx`
- 配置位置: 不涉及配置。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `docs/hf-design-system.md` | HF 化统一契约 | 否 |
| `web/app/src/components/hf/*` | PageHeader、EmptyState、CardSkeleton、Tag 等共享组件 | 暂不改，现有能力足够 |
| `web/app/src/app/(dashboard)/codesets/page.tsx` | 黄金列表页参考 | 否 |
| `web/app/src/app/(dashboard)/diagram-sets/[id]/page.tsx` | 编辑器详情页 HF chrome 参考 | 否 |
| `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx` | 文档详情页 HF chrome 参考 | 否 |
| `web/app/src/app/(dashboard)/workbench/page.tsx` | Workbench 欢迎页与最近打开 | 是，简单信息页 full-HF |
| `web/app/src/app/(dashboard)/workbench/code/page.tsx` | Code placeholder | 是，简单信息页 full-HF |
| `web/app/src/app/(dashboard)/workbench/doc/page.tsx` | Doc workbench 生命周期与加载/空态 | 是，chrome-only |
| `web/app/src/components/doc-workbench/DocWorkbenchShell.tsx` | Doc 顶栏、右侧 AI rail 外壳 | 是，chrome-only |
| `web/app/src/app/(dashboard)/workbench/draw/page.tsx` | Draw 路由包装，核心在 `DrawShell` | 页面本身基本不改，必要改同目录外壳组件 |
| `web/app/src/app/(dashboard)/workbench/draw/DrawShell.tsx` | Draw 顶层状态与发布/保存 badge | 是，chrome-only |
| `web/app/src/app/(dashboard)/workbench/draw/components/layout/*` | Draw toolbar、panel 外壳 | 是，chrome-only |
| `web/app/src/app/(dashboard)/codesets/[id]/_components.tsx` | run/artifact 共用卡片与顶栏 | 可小改，限制在 codeset 长尾外壳 |
| `web/app/src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx` | Run detail | 是，chrome-only |
| `web/app/src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx` | Artifact detail | 是，chrome-only |
| `web/app/src/app/(dashboard)/codesets/[id]/agent/decks/page.tsx` | Deck 管理与 SkillEditor | 是，SkillEditor 核心不改 |
| `web/app/src/app/(dashboard)/codesets/[id]/agent/run/[slug]/page.tsx` | Agent run 配置、SSE streaming、结果 | 是，streaming/preview 核心不改 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户进入目标页面
  -> React Query / local state 拉取数据
  -> 页面外壳展示 header、toolbar、卡片、空态、表单
  -> 编辑器/画布/streaming 子组件或函数处理核心交互
```

### 2.2 关键调用说明

- `workbench/doc/page.tsx` 管理草稿列表、加载、防抖保存、发布状态，核心编辑与 AI 对话在 `DocWorkbenchShell`/`DocCanvas`/`DocAiRail`。
- `workbench/draw/DrawShell.tsx` 管理图引擎、draft、发布、导出、布局持久化，核心画布与预览在 `CanvasArea` 与各 engine adapter。
- `agent/run/[slug]/page.tsx` 使用 `api.agent.stream` 消费 SSE，实时更新步骤和结果。
- `runs/[runId]` 与 `artifacts/[artifactId]` 使用 `_components` 中的工作流与产物展示组件。

## 3. 当前实现机制

### 3.1 功能行为

- 页面功能完整，包括新建/选择/保存/发布/导出、下载产物、提交反馈、创建修订、复制/删除 deck、运行 agent deck、SSE 步骤流与结果渲染。

### 3.2 关键逻辑

- 业务动作通过 `api` 客户端与 mutation 实现。
- 表单状态和 streaming 状态由页面内 React state 管理。
- editor/canvas/preview 为独立组件，不应重构。

### 3.3 已有保护/约束

- 已改造参考页采用 `PageHeader`、`CardSkeleton`、`EmptyState`、`Tag`、细黑边框和黑 primary。
- 多处已使用 `Button` 默认 primary（黑）和 `Card` 默认 HF shadow。
- `_components.tsx` 部分组件已经接近 HF 风格。

## 4. 已知问题

- Workbench home、code placeholder 仍偏旧卡片/欢迎页样式，未复用 HF 空态组件。
- Workbench doc/draw 顶栏仍有蓝色/琥珀色提示作为主题强调，存在“去金”缺口。
- Agent run/decks/detail 页仍有默认 `Card`、旧 `Skeleton`、`Separator`、`Badge`、tabs 与旧空态。
- `agent/run/[slug]` 是流式控制台，不适合大范围重排。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Web 前端页面层与少量同目录/同域外壳组件。

### 5.2 相关接口

- 仅继续调用现有 API，不改接口。

### 5.3 相关配置

- 不涉及配置。

### 5.4 相关表结构 / 存储结构

- 不涉及表结构或存储。

## 6. 上下游影响

### 6.1 上游依赖

- 依赖现有 `hf/` 组件、UI 原语、i18n key、API 类型。

### 6.2 下游影响

- Reviewer 后续 build/screenshot 会覆盖视觉与类型问题。
- 本轮不运行 build/npm，验证只做静态复核与范围检查。

## 7. 现状结论

- 当前方案是否满足需求: 部分满足；主参考页已 HF 化，长尾页需收敛。
- 主要缺口: 目标页 chrome、空态、加载态、tabs、按钮和部分状态色未统一。
- 后续设计重点: 借 HF 皮、不改骨；只改外壳和简单信息页，明确保留重交互核心。
