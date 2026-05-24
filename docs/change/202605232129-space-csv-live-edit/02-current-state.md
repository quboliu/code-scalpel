# 02 - 现状分析

- Task ID: 202605232129-space-csv-live-edit
- 日期：2026-05-23

## 一、当前 CSV 编辑器实现

**主文件**：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvEditor.tsx`（290 行）

关键代码事实：

| 位置 | 现状 |
|---|---|
| `CsvEditor.tsx:35-37` | `parseCsvContent(normalizedDraft)` 在 useMemo 内全表 parse |
| `CsvEditor.tsx:45` | `MAX_GRID_RENDER_ROWS = 500` 硬上限 |
| `CsvEditor.tsx:46-48` | 超过则计算 `truncatedRows`，UI 给"切到文本模式"横幅 |
| `CsvEditor.tsx:50-53` | `syncDraft(nextRows)` = `stringifyCsvContent(nextRows)` + `setDraft(next)` |
| `CsvEditor.tsx:65-85` | `confirmEdit`：`rows.map(row => [...row])` 全表 clone |
| `CsvEditor.tsx:216-218` | 单元格内容只在 `onDoubleClick` 进入编辑态 |
| `CsvEditor.tsx:230` | `rectRows.slice(1, 1 + MAX_GRID_RENDER_ROWS)` 渲染裁剪 |
| `CsvEditor.tsx:282-286` | 截断提示 banner |

**核心问题链**：
```
cell 输入
  ↓
confirmEdit
  ↓ O(N×M) clone + O(N×M) stringify
syncDraft → setDraft(全表字符串)
  ↓ draft prop 变化
useMemo parseCsvContent → 全表 parse
  ↓
重新 render <table>（无虚拟化）
```

**CSV parser**：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/csv.ts`
- 自研 RFC 4180 字符级状态机；正常引用 / 转义 / CRLF 归一
- 无 papaparse 依赖；同步实现，可被 Web Worker 复用

## 二、Markdown Live 编辑器参考实现（要对齐的标杆）

**主文件**：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`

| 位置 | 实现 |
|---|---|
| `MarkdownEditor.tsx:59-110` | `MarkdownLiveBody` 子组件 + `key={path}` 强制 remount |
| `MarkdownEditor.tsx:71-75` | `parseMarkdownToValue` 仅在 mount 时跑一次 |
| `MarkdownEditor.tsx:77-81` | `usePlateEditor({ plugins, components, value: initialValue })` |
| `MarkdownEditor.tsx:97-103` | `onChange` → 800ms `setTimeout` debounce → `valueToMarkdown` → `onMarkdownChange` |
| `MarkdownEditor.tsx:130-139` | 父级用 `key={path}` 切文件 |

**Pattern 总结**：编辑器内部维护"富格式 state"（Slate Value），按键直接更新 state；
仅在 800ms idle 后才把 Value 序列化回 markdown 字符串、交给父 hook。

## 三、父级 hook 与持久化链路

**`use-space-file.ts`**：
- `draft` state 由 setDraft 更新
- 内部 `setTimeout` 1500ms 后调用 `api.space.updateContent(projectId, path, draft, baseRevisionId)`
- 切文件、卸载时清 timer
- 乐观锁：`base_revision_id` 与后端比对，冲突走 `ErrRevisionConflict`

**关键限制**：父 hook 把 `draft: string` 当作 source of truth；CSV 编辑器无法把
"未序列化的内存 rows" 直接交给父。**需要让父支持 `flush()` 回调拿到最新序列化串。**

## 四、后端持久化路径与上限

**`pkg/api/space/service.go`**：
- `maxInlineSpaceBytes = 1 MB`：UTF-8 内联文件上限；超过 `ErrUnsupportedContent`
- `maxSpaceUploadBytes = 5 MB`：base64 上传上限；超过 `ErrUploadTooLarge`
- `createRevision()` 整文件存 `content_text` + SHA256
- 仅 `storage_backend = 'inline'` 路径，没有外部 blob 路径
- 接口 `PUT /projects/:id/space/content?path=...`，全文覆盖；**无 PATCH 端点**

实际历史：本任务样本 `01-gin-callgraph.csv` 原始 5.3MB 被后端拒（5MB upload 上限），
trim 到 1000 行 / 121KB 后才通过。所以**真实可放进 Space 的 CSV 上限是 1MB inline**。

## 五、已有但未用的依赖

| 依赖 | 版本 | 当前用途 | 本任务可用 |
|---|---|---|---|
| `react-virtuoso` | 4.18.4 | **未用** | ✅ `TableVirtuoso` 行虚拟化 |
| `@monaco-editor/react` | 4.7.0 | text 模式 fallback | ✅ 继续作 text fallback |
| `@udecode/plate-*` | 48.x | markdown live | 无关 |
| `nanoid` | (需确认) | 不确定 | ✅ rowId 生成 |
| `@tanstack/react-query` | 5.62.x | 数据获取 | 无关 |

**未引入**：papaparse / csv-parse / react-table / @tanstack/table / ag-grid /
handsontable / glide-data-grid / gridjs。

## 六、SpaceShell 父链高度链（防止再次踩坑）

经上次 `202605231236-space-scroll-isolation` 修复后：

```
ImmersiveLayout outer  h-[100dvh] flex flex-col
└─ <main>              flex flex-1 flex-col overflow-hidden
   └─ CodesetLayout    flex flex-1 flex-col overflow-hidden (space 路由分支)
      └─ SpaceShell    flex flex-1 min-h-0 overflow-hidden
         └─ section (中间编辑器栏)  min-h-0 flex-1 overflow-hidden
            └─ CsvEditor 必须自己 h-full + 内部 overflow-auto
```

CsvEditor 当前外层用 `flex h-full flex-col` 并在
`<div className="min-h-0 flex-1 overflow-auto">` 内放 `<table>` —— 这条链已工作。
**新方案的 TableVirtuoso 容器必须维持同样的"自己 overflow-auto，不外泄"约束。**

## 七、潜在受影响上下游

- `web/app/src/__tests__/space/markdown-roundtrip.test.ts` —— 不受影响（仅 markdown）
- `_lib/csv.ts` 抽 export 不能破坏其它 import（grep 仅 CsvEditor 用）
- `commands.md` 与 task 文档约定（按 CLAUDE.md）
