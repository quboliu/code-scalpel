# 02 现状分析

## 文档信息

- Task ID: 202605300323-workbench-doc-ui-mvp
- 需求标题: Workbench Doc 创作模式 UI MVP
- 日期: 2026-05-30
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- `/workbench/doc`: `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- Workbench layout: `web/app/src/app/(dashboard)/workbench/layout.tsx`
- Doc Collections detail: `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`
- Markdown source editor: `web/app/src/components/doc-collection/MarkdownSourceEditor.tsx`
- Markdown preview: `web/app/src/components/doc-collection/MarkdownView.tsx`
- API client: `web/app/src/lib/api.ts`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `workbench/doc/page.tsx` | 当前占位页 | 是 |
| `MarkdownSourceEditor.tsx` | Monaco markdown 编辑器 | 复用 |
| `MarkdownView.tsx` | Markdown + 图表渲染 | 复用 |
| `api.ts` | Doc Creation API client 已存在 | 视缺口小改 |

## 2. 当前数据流 / 调用链

### 2.1 当前占位链路

```text
/workbench/doc
  -> 静态 Card placeholder
```

### 2.2 目标调用链

```text
加载页面
  -> GET /doc-creation/documents
  -> GET /doc-creation/templates

创建草稿
  -> POST /doc-creation/documents

编辑正文
  -> PATCH /doc-creation/documents/:id
  -> GET /doc-creation/documents/:id/revisions

生成建议
  -> POST /doc-creation/plans
  -> POST /doc-creation/plans/:id/confirm
  -> POST /doc-creation/plans/:id/generate
  -> GET /doc-creation/documents/:id/proposals

接受/拒绝
  -> POST /doc-creation/proposals/:id/apply
  -> POST /doc-creation/proposals/:id/reject
```

## 3. 当前实现机制

- Doc Collections detail 已有编辑/预览切换和 autosave，可复用思想但不能照搬资产管理页。
- `MarkdownSourceEditor` 已支持 debounced autosave 和 onChange live 回调。
- `MarkdownView` 已支持 GFM、Things 主题和 fenced diagram 渲染。
- `/doc-creation` API client 已在上一任务补齐。

## 4. 已知问题

- 前端全量 `tsc` 当前受既有 observability fixture 类型缺口阻塞。
- `next lint` 当前会进入 ESLint 初始化提示，不能作为本任务硬验证。
- 后端 proposal 仍是 deterministic MVP，页面必须展示 proposal/revision 的真实状态，不能把未发生的过程标为完成。

## 5. 上下游影响

### 5.1 上游依赖

- 依赖上一任务已推送的 `/doc-creation` API。
- 依赖 React Query、Sonner、lucide、现有 UI primitives。

### 5.2 下游影响

- 后续真实 agent 可替换 generatePlan 行为，不必重写 UI 主路径。
- 后续 evidence/trace 可挂到左侧过程栏。

## 6. 现状结论

- 当前方案是否满足需求: 不满足，仍是占位页。
- 主要缺口: 工作台 UI、plan/proposal 交互、live 预览。
- 后续设计重点: 在单页内完成最小可用闭环，同时保留可扩展的 trace/evidence 容器。
