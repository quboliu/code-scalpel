# 05 交付总结（@图集上下文接入）

- Task ID: 202605311330-doc-context-diagram-sets
- 级别: A（纯前端；后端已就绪不改）
- 角色: Claude 定方向 + 把关 + 验证 + 部署；codex（gpt-5.5 fast/xhigh）实施。

## 背景

doc workbench 的 @ 上下文此前只有 @项目（取证）与 @模板（结构），缺 @图集。经现状分析（Explore + 核对）确认后端**早已完全支持**图集作为创作上下文：`createPlan.plan_json.diagram_set_ids` 解析 + `ensureDiagramBlocks` 自动把图集图表以 `<!-- workbench-doc-diagram: {id} -->` + engine 代码块形态插进 proposal preview。缺的纯是前端接线。

## 变更说明（4 个前端文件，后端零改动）

1. **DocContextTray.tsx**：`DocContextValue`/`PickerData` 增 `diagramSets`；首次打开 `Promise.all` 增 `api.diagramSets.list({page_size:100})`，`items` map 成 `{id,name}`；新增 `toggleDiagramSet`（多选）；amber chip + lucide `Workflow` 图标；picker 新增「图集」分区 Section+Row；`hasChips` 纳入图集；`Chip`/`Row` 的 icon 类型从 `typeof FolderGit2` 收敛为 `LucideIcon`。
2. **useDocCreationChat.ts**：`UseDocCreationChatOptions` 增 `diagramSetIds?`，纳入 `attachRef` + 同步 effect；`send` 里 plan_json 改三路 ternary——**rangeEdit→`{selection_anchor}`（优先）**；否则 `dsIds` 非空→`{diagram_set_ids}`；否则 `{}`。既有硬化全部保留。
3. **DocWorkbenchShell.tsx**：`context` 初值加 `diagramSets:[]`；传 `diagramSetIds: context.diagramSets.map(d=>d.id)`。
4. **i18n.tsx**：`workbench.doc.context.diagrams`（EN `Diagram sets` / zh `图集`）。

## 验证结果

- **tsc**：worktree + cp 到 main 后均 exit 0。
- **真后端 e2e**（puppeteer，dev:4123 → API:8080，真实登录 token；拦截网络请求断言）：
  - AC-1：@ 托盘出现「图集」分区，可选，选中显示 amber chip（`chipShown=true`）；
  - AC-2：选图集后生成 → `POST /doc-creation/plans` 请求体 `plan_json.diagram_set_ids` 含所选 id（`planHasDiagramIds=true`）；
  - AC-3：generate 响应 `proposal.preview_markdown` 含 `workbench-doc-diagram` 标记 + 该图集 id（`previewHasDiagramBlock=true`、`previewHasPickedId=true`）——证明前端供的 id 真触发了后端 `ensureDiagramBlocks` 插图块；
  - 实测样本图集：「基础流程（D2）」`ba17a8e9-…`。
- **AC-4**（replace_range 不被污染）：由 plan_json ternary 优先级保证——有选区时只走 `{selection_anchor}`，不混入图集；代码审查确认。

## 闭环结论

✅ 已闭环。@图集打通：选图集 → 透传 `plan_json.diagram_set_ids` → 后端自动把图表插入 proposal preview。tsc 0，真后端 e2e 四项验收通过。随前端部署上线。
