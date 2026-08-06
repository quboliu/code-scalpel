# 02 现状分析

## 文档信息

- Task ID: 202605310435-doc-workbench-obsidian-cursor
- 日期: 2026-05-31
- 说明: 现状地图由 `/grill-with-docs` 期间两轮代码勘探得出，含 file:line 证据。

## 1. 路由与页面

- 页面: `web/app/src/app/(dashboard)/workbench/doc/page.tsx`（约 2800 行，单文件含 10+ 子组件）
- 布局: `web/app/src/app/(dashboard)/workbench/layout.tsx`（透传）
- 顶层渲染: 顶部 header（文档选择器 + 新建 + 保存状态）+ **固定三栏 grid**
  - 左: `TracePanel`（trace/proposals/revisions/publish/collaborators）
  - 中: `LiveDocumentWorkspace`（Monaco 编辑器 + markdown 预览分栏）
  - 右: `CreationControlPanel`（goal/intent/templates/sources/diagram sets/plan-JSON/presets + DLP/web 搜索/评论）

## 2. 编辑器现状（关键）

- 实际编辑器: `components/doc-collection/MarkdownSourceEditor.tsx` —— **Monaco**（markdown 语言、裸源码、debounce 自动保存）
- 只读渲染: `components/doc-collection/MarkdownView.tsx`（GFM）
- **Plate 孤岛**: `@udecode/plate*`（v48 全家桶）与 `components/doc-collection/PlateEditor.tsx` **均已安装/存在，但全仓库无任何页面引用**——死代码。

## 3. 后端与数据模型

- `documents` 表（`internal/models/document.go`）：`content` JSONB（原为 Plate JSON 预留，实际空 `{}`）、`markdown` TEXT（**前端真正写入的内容**）。
- `Draft ≡ Document`（已由代码定论）：`doccreation/handler.go` 的 `ListDrafts` 调 `listDocuments(c,"drafts")`，与 legacy 别名 `ListDocuments` 同查询、仅响应 key 不同；无独立 Draft 表。
- 派生表: `document_revisions` / `document_change_proposals` / `document_collaborators` / `document_templates(_versions)`，均挂在 Document 上。
- Proposal 走 **markdown**：`preview_markdown` + `patch_json`；Revision 是 markdown 快照。

## 4. 前端状态与调用

- 状态: 约 18 个 `useState` + 9 个 React Query 查询 + 20+ mutation，全堆在 `page.tsx`。
- API: `web/app/src/lib/api.ts` 的 `docCreation.*`（drafts/plans/proposals/revisions/collaborators/comments/dlp/web-search/discover 等）。

## 5. 兄弟界面

- `/workbench`（卡片入口）、`/workbench/draw`（DrawShell，**已是 chat UI**，拟复用其对话外壳）、`/workbench/doc`（本页）、`/workbench/code`（占位）。
- `/doc-collections/[id]`：另一界面，**共用同一 `documents` 表**，同样用 Monaco markdown，未用 PlateEditor。

## 6. i18n 现状

- 本页 **所有 UI 文案硬编码中文**（全站唯一例外）；仅 `workbench.*` 卡片层 key 走了 i18n。

## 7. 已知问题（对应痛点）

- 三栏 10 面板全摊开 → 过载（A）；主闭环混在 DLP/web/预设里 → 被埋（B）；手搓样式 → 粗糙（C）；Monaco 源码态 → 编辑差（D）。
