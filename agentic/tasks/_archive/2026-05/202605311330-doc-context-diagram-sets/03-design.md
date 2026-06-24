# 03 方案设计（@图集 上下文接入）

- Task ID: 202605311330-doc-context-diagram-sets
- 级别: A（纯前端；后端已就绪不改）
- 角色: Claude 定方向 + 把关 + 验证；codex（gpt-5.5 fast/xhigh）实施。

## 背景与结论

后端**已完全支持**图集作为创作上下文：

- `createPlan` 请求体 `plan_json`（`json.RawMessage`）已解析 `diagram_set_ids: []string`（`pkg/api/doccreation/service.go:3439` `diagramSetIDsFromPlanJSON`）。
- 生成流程 `ensureDiagramBlocks`（service.go:3275-3301）按 `diagram_set_ids` 查 `DiagramSet`，把图表以
  `<!-- workbench-doc-diagram: {id} -->` + ` ```{engine}\n{source}\n``` ` 形态插进 proposal preview。
- 前端 `api.diagramSets.list()` 已有，返回 `{ items: DiagramSetDetail[] }`（含 `id`/`name`/`engine`）。

**缺的只是前端接线**：`DocContextTray` 无图集选择器；`useDocCreationChat` 无 `diagramSetIds` 参数、`createPlan` 未拼 `plan_json.diagram_set_ids`；`DocWorkbenchShell` 的 `context` 未带图集。

## 设计（codex 按此实现，纯前端）

### 1. `DocContextTray.tsx`（仿 @项目 的多选扩展）

- `DocContextValue` 增 `diagramSets: Array<{ id: string; name: string }>`。
- `PickerData` 增 `diagramSets: Array<{ id: string; name: string }>`。
- 首次打开拉列表：`Promise.all` 里增 `api.diagramSets.list({ page_size: 100 })`，把 `res.items` map 成 `{ id, name }`（name 直接用 `it.name`）。
- 新增 `toggleDiagramSet`（多选，逻辑同 `toggleProject`）。
- `Chip` 组件 `tone` 增第 3 色 `'amber'`（`border-amber-200 bg-amber-50 text-amber-700`）；图集用 lucide `Workflow` 图标。
- `hasChips` 纳入 `value.diagramSets.length > 0`；chips 区渲染图集 chip；picker 里新增一段 `<Section title={t('workbench.doc.context.diagrams')} />` + 对应 `Row` 列表（active 判定 `value.diagramSets.some(...)`）。

### 2. `useDocCreationChat.ts`

- `UseDocCreationChatOptions` 增 `diagramSetIds?: string[]`；解构 + 纳入 `attachRef`（连同同步它的 `useEffect` 依赖）。
- `send` 里：从 `attachRef.current` 取 `diagramSetIds`。**仅非选区（非 rangeEdit）路径**拼 `plan_json: { diagram_set_ids: dsIds }`（dsIds 非空时）。
  - rangeEdit 路径的 `plan_json: { selection_anchor }` **保持不变**，不混入图集（replace_range 后端本就跳过 ensureDiagramBlocks）。
  - 细修（refinement）路径是非选区 rewrite_document → 自动带上图集，符合预期（细修后图表仍在）。

### 3. `DocWorkbenchShell.tsx`

- `context` 初始值 `useState<DocContextValue>({ projects: [], template: null })` → 增 `diagramSets: []`。
- 传给 `useDocCreationChat` 增 `diagramSetIds: context.diagramSets.map((d) => d.id)`。

### 4. `i18n.tsx`

- 增 `workbench.doc.context.diagrams`：EN `'Diagram sets'` / zh `'图集'`。中英两份 locale 都加。

### 5. `api.ts`

- `createPlan` 的 `plan_json?: unknown` 已够用，**不改类型**（避免 churn）。

## 不做（边界）

- 不改任何后端 Go、不改 createPlan/generate 契约、不动 replace_range 逻辑。
- 不做图集预览缩略图/搜索过滤（picker 只列表 + 多选，与 @项目 一致）。
- 不引入图集分页加载（page_size 100 一次拉，与 @项目一致）。

## 验收（Claude 把关 + 真后端验证）

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | @图集可选 | @ 托盘出现「图集」分区，可多选，选中显示 amber chip |
| AC-2 | 透传后端 | 选图集后生成 → createPlan 带 `plan_json.diagram_set_ids` |
| AC-3 | 图块插入 | 生成的 proposal preview 含 `workbench-doc-diagram` 标记 + 对应 engine 代码块（证明 ensureDiagramBlocks 由前端供的 id 触发）|
| AC-4 | 不污染选区编辑 | 有选区（replace_range）时 plan_json 仍只含 selection_anchor，不带图集 |
| AC-5 | 质量 | tsc 0；真后端 e2e |

## codex 实施边界

- **只改 4 个前端文件**：`DocContextTray.tsx`、`useDocCreationChat.ts`、`DocWorkbenchShell.tsx`、`i18n.tsx`。
- **禁止**：改后端 Go / api.ts 契约；跑 docker/compose/部署/任何 live stack 操作；动 replace_range。
- 自检 tsc（worktree 有 node_modules）。产出后由 Claude 审 diff、真后端验证、部署。
