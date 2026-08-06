# 02 现状分析

## 文档信息

- Task ID: 202606010548-studio-s5-publish-entrypoints
- 需求标题: Studio S5 入口深链与编辑器内公共发布
- 日期: 2026-06-01
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/studio/page.tsx`
- Doc 工作台: `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- Doc 顶栏: `web/app/src/components/doc-workbench/DocWorkbenchShell.tsx`
- Draw 工作台: `web/app/src/app/(dashboard)/workbench/draw/DrawShell.tsx`
- Draw 顶栏: `web/app/src/app/(dashboard)/workbench/draw/components/layout/TopToolbar.tsx`
- API 封装: `web/app/src/lib/api.ts`
- 文案: `web/app/src/lib/i18n.tsx`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `api.ts` | 统一 fetchApi 与类型定义 | 是 |
| `studio/page.tsx` | Studio 资产列表与打开动作 | 是 |
| `workbench/doc/page.tsx` | Doc 文档列表、加载、自动保存、导出对话框接线 | 是 |
| `DocWorkbenchShell.tsx` | Doc 顶栏按钮与布局 | 是 |
| `DrawShell.tsx` | Draw active 图、自动保存、toolbar 接线 | 是 |
| `TopToolbar.tsx` | Draw 顶栏控件渲染 | 是 |
| `i18n.tsx` | 中英文文案 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
Studio 资产卡片
  -> openAsset(asset)
  -> diagram: /workbench/draw#load-diagram=<id>
  -> doc: /workbench/doc
```

```text
Doc 工作台启动
  -> api.docCreation.listDrafts()
  -> loadDoc(docs[0].id)
  -> api.docCreation.getDraft(id)
```

```text
Doc 顶栏 Export 现状
  -> DocWorkbenchShell onPublish
  -> DocPublishDialog
  -> api.docCreation.publishDraft()
  -> /doc-creation/drafts/:id/publish
```

```text
Draw 工作台
  -> useServerDiagramDraft()
  -> draft.activeId / draft.saveNow()
  -> TopToolbar 只接导出、源码、保存、主题
```

### 2.2 关键调用说明

- `api.ts` 已有 `diagramSets.get(id)`，返回 `DiagramSetDetail`，其中已包含 `latest_version_no?`。
- `api.ts` 已有 `documents.get(id)`，返回 `DocumentItem`，但 `DocumentItem` 还没有声明发布字段。
- `fetchApi` 已统一注入 JSON Content-Type 和 Authorization，失败时抛 `ApiError(status, message, body)`。
- `DocPublishDialog` 的 publishDraft 语义是导出到 Space，不是公共发布。

## 3. 当前实现机制

### 3.1 功能行为

- Studio 图卡可通过 hash 打开 Draw，文卡尚未带文档 id。
- Doc 工作台每次启动默认加载第一篇 draft。
- Doc 顶栏已有一个 UploadCloud 按钮，文案为 `workbench.doc.shell.publish`，实际打开 Export-to-Space 对话框。
- Draw 顶栏的文案有部分硬编码，包括“我的图集”、保存 toast、保存 badge。

### 3.2 关键逻辑

- Doc 自动保存通过 `scheduleSave` 防抖调用 `api.docCreation.updateDraft`。
- Doc 发送 AI 指令前通过 `flushPendingSave` 先保存当前 markdown。
- Draw 自动保存由 `useServerDiagramDraft` 负责，`activeId` 表示已有服务端图。
- Draw 当前 `TopToolbar` 可接受任意 `exportControl`，适合新增发布控件插槽或 props。

### 3.3 已有保护/约束

- `mounted` ref 避免 Doc 页面卸载后 setState。
- `ApiError` 可用于 409 冲突分支。
- i18n 已有中英字典和 `t(key, params)` 使用方式。

## 4. 已知问题

- Doc 深链缺失。
- Doc 现有 Publish 文案误导。
- Doc 和 Draw 未读取公共发布状态。
- Draw publish 尚未处理 `expected_version_no`。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- 前端页面、组件、API 封装与 i18n。

### 5.2 相关接口

- `GET /documents/:id`
- `POST /documents/:id/publish`
- `POST /documents/:id/unpublish`
- `GET /diagrams/:id`
- `POST /diagrams/:id/publish`
- `POST /diagrams/:id/unpublish`
- `POST /doc-creation/drafts/:id/publish` 保留语义，仅前端改名为 Export to Space。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 不涉及。

## 6. 上下游影响

### 6.1 上游依赖

- 后端必须按契约返回 published 指针与 `has_unpublished_changes`。
- Draw publish 前依赖 diagram detail 的 `latest_version_no`。

### 6.2 下游影响

- Studio 的 doc open 行为会进入具体文档，改善入口体验。
- Doc / Draw 顶栏新增按钮，需保证空间不挤压标题和已有控件。
- 公共发布状态只在当前编辑器内展示，不影响列表缓存。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: API 封装、Doc 深链、Doc/Draw 发布控件与状态管理、i18n 改名。
- 后续设计重点: 最小接线，复用现有数据流，不改自动保存和导出到 Space。
