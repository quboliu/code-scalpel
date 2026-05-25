# Discussion brief — Space CSV Live editing

This brief is the shared input for claude / codex / agy three-way discussion.
Each reviewer should produce an independent design proposal answering the
"deliverables" section at the bottom. Don't read each other's outputs first.

## Scope

为 Space 模块的 CSV 视图增加 **类 Markdown Live 即时编辑** 能力。
*不要* 改后端、不要改文件协议；前端能力升级为主。
**性能必须显式说明**：哪些操作 O(1)，哪些 O(行)，哪些 O(全表)，以及在
1k / 10k / 100k 行场景下用户感知的卡顿点。

## 现状事实（不要重复调研，直接引用）

### Frontend

- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvEditor.tsx`
  - 290 行；原生 `<table>` + 双击单元格弹 `<input>`；**MAX_GRID_RENDER_ROWS=500**；
    超过显示横幅"切到文本模式"。
  - 每次单元格 `confirmEdit`：`rows.map(row => [...row])` 全量克隆 →
    `stringifyCsvContent(nextRows)` 全量序列化 → `setDraft(next)`。
  - draft → useMemo `parseCsvContent` 重新 parse 全表。
- `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/csv.ts`
  - 自研 RFC 4180 字符级状态机 parser；无 papaparse 依赖。
- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`
  - Live 模式 = `MarkdownLiveBody` 子组件 + `key={path}` 强制 remount。
  - Plate（`@udecode/plate-core/react`）+ Slate；`onChange` → 800ms debounce → `valueToMarkdown(editor, value)` → `setDraft`。
- 父级 hook `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/use-space-file.ts`
  - `setDraft` 后 1.5s 自动保存到后端 `PUT /projects/:id/space/content?path=...`。
  - 乐观锁 `base_revision_id`，冲突走 `ErrRevisionConflict`。
- 已有但未用：`react-virtuoso@4.18.4`。
- 已用：`@monaco-editor/react@4.7.0`（已是 text-fallback 模式）。
- **未引入**：papaparse、react-table、@tanstack/table、ag-grid、handsontable、glide-data-grid、gridjs。

### Backend (Go / Gin)

- `pkg/api/space/service.go` 常量：
  - `maxInlineSpaceBytes = 1 MB`（UTF-8 文本上限）
  - `maxSpaceUploadBytes = 5 MB`（base64 上传上限）
- `PUT /projects/:id/space/content` —— **整文件覆盖，无 PATCH**。
- revisions 全量保留 `content_text` + SHA256；optimistic concurrency 已具备。

### Fixture 数据规模

- `scripts/space-samples/csv/01-gin-callgraph.csv` —— 121 KB / 1001 行
- `scripts/space-samples/csv/02-route-table-zh-en.csv` —— 2.6 KB / 30 行
- `scripts/space-samples/csv/03-large-log-1000-rows.csv` —— 85 KB / 1001 行
- README 显式标注 "500+ 行压测"；但当前实现已被 500 行硬上限阻断。

## 性能问题清单（必须解决或显式承认不解决）

1. **全表 stringify 每次按键**：当 N×M ≥ 1k×10 时，每次按键 confirm 触发一次
   全量序列化 + setDraft + 上层 1.5s timer，键入流畅度受到全表大小影响。
2. **rows 全量 clone**：`rows.map(row => [...row])` 是 O(N×M) 拷贝。
3. **useMemo 全量 parse**：draft 变化 → 重新 parse；与上面 stringify 形成
   "改一个 cell → stringify 全表 → useMemo 重 parse 全表"的来回开销。
4. **无虚拟化**：DOM 直接渲染 500 行 × M 列；浏览器 layout/paint 成本高。
5. **无列虚拟化**：宽表（>50 列）也无应对。
6. **双击进入编辑**：与 markdown "即编即所见" 的体验割裂。

## 边界约束（不可违反）

- 不动后端 inline 1MB 上限；CSV ≥ 1MB 的用例显式提示 "需要外部工具或拆分"。
- 不引入需要 license/付费的 grid（ag-grid Enterprise / handsontable Pro 等）。
- 保留双向：grid ⇄ text(monaco) 切换无损（与 markdown 同模式）。
- 与现有 use-space-file 1.5s autosave / 乐观锁兼容。
- 与 SpaceShell 三栏 flex / overflow-hidden 父链兼容（不允许 grid 自带页级滚动）。
- 与 markdown 一样支持 read-only 模式。

## Deliverables（每方独立出，不要互相参考）

请按以下结构产出，不超过 800 字：

1. **编辑器/虚拟化选型** —— 至少给出 2 个候选 + 推荐 + 拒绝理由。要点：
   - 是否引入第三方 grid 库；如果引入，bundle 体积 / SSR 兼容性。
   - 行虚拟化：react-virtuoso vs @tanstack/react-virtual。
   - 列虚拟化是否需要。
2. **数据模型** —— state 形状、单元格 patch 模型、是否仍用 `string[][]` 或换
   `Map<rowId, Map<col, string>>` 类的稀疏结构。
3. **序列化与持久化策略** ——
   - 单元格编辑何时触发 stringify？立即 / debounce / blur？
   - 是否引入 dirty-cell 集合，把 stringify 推迟到 autosave 时机？
   - 是否引入 ID 行模型（rowId 而非 index）以支持后续 patch protocol？
4. **交互模型** —— 单击 vs 双击进入编辑、Excel 键位（Enter/Tab/Esc/方向键/
   F2）、列宽调整、固定首列/首行、复制粘贴（多 cell）、撤销/重做。
5. **性能边界与降级策略** —— 1k / 10k / 100k 行各场景的预期行为；什么时候
   强制切回 text 模式；阻止用户加载的硬阈值。
6. **变更面（前端）** —— 列出需要新增 / 修改 / 拆分的文件清单（不写代码）。
7. **风险与回滚** —— 主要风险三条 + 回滚成本一句话。

## 评审视角差异化

- **codex**：偏实施视角，告诉我"如果让你写，你会怎么拆 PR / 落第一个可发布
  增量"。
- **agy**：偏架构与对比视角，告诉我"react-virtuoso / tanstack-virtual /
  glide-data-grid / 自研 windowing 的取舍坐标"。
