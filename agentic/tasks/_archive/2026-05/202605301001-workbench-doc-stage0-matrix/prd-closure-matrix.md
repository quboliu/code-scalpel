# Workbench Doc PRD 闭环矩阵

- Task ID: 202605301001-workbench-doc-stage0-matrix
- Source of truth: GitHub Issue #30 + `agentic/tasks/202605300255-workbench-doc-prd/prd.md`
- 当前结论: Issue #30 对应的 Workbench Doc PRD 已完成标准代码闭环；自动发现项目、联网搜索、评论线程、多人实时协同和完整 agent trace events graph 按原 PRD 边界后置。

## 用户故事矩阵

| 编号 | PRD 用户故事摘要 | 当前状态 | 证据 / 缺口 | 阶段 |
| --- | --- | --- | --- | --- |
| US-01 | 打开 `/workbench/doc` 看到创作工作区 | 已闭环 | `202605300323` 交付和 Puppeteer 冒烟；页面已三栏 | Stage 1 回归 |
| US-02 | 右栏输入创作目标让 agent 规划文档 | 已闭环 | Stage 2 接入真实 Doc Agent runner，runtime 不可用时透明 fallback；计划/生成 API 与 UI 已回归 | Stage 2 |
| US-03 | 不选项目也能创建普通文档 | 已闭环 | plan/source 支持 0 项目；草稿 API 可创建 | Stage 1 回归 |
| US-04 | 手动选择多个项目作为来源 | 已闭环 | `202605300347` 交付；source_project_ids 进 plan/proposal/revision | Stage 1 回归 |
| US-05 | 先看到结构化创作计划 | 已闭环 | `doc_creation_plans` 独立记录 goal/source/template/apply/web/operation/plan_json，confirm 后才 generate | Stage 2 |
| US-06 | 编辑创作计划结构化字段 | 已闭环 | UI 可编辑 goal、operation、language、source projects、template、diagram sets、apply mode 和 plan_json | Stage 11 |
| US-07 | 查看计划 JSON | 已闭环 | `202605300600` 交付；页面有 plan JSON | Stage 1 回归 |
| US-08 | 选择文档模板版本 | 已闭环 | `202605300404` 交付；system templates list/select | Stage 1 回归 |
| US-09 | 不选模板也能生成 | 已闭环 | service 支持 template nil；UI 可选无模板 | Stage 1 回归 |
| US-10 | 看到 agent 推荐模板原因 | 已闭环 | Stage 11 在 `plan_json.template_recommendation` 写入推荐模板与理由，前端当前计划展示 | Stage 11 |
| US-11 | 中间画布直接手写正文 | 已闭环 | UI 中央编辑器 + updateDraft | Stage 1 回归 |
| US-12 | 手写时自动创建草稿 | 已闭环 | `202605301007` 实现；`202605301012` 浏览器 smoke 使用干净用户验证空状态输入存在，API smoke 验证 markdown 创建后保留 | Stage 1 |
| US-13 | 默认 Live 模式编辑 Markdown | 已闭环 | Workbench Doc 中央画布为 Markdown source + live preview，manual-first/browser smoke 覆盖 | Stage 1 |
| US-14 | 已有草稿继续对话让 agent 修改 | 已闭环 | plan target_document_id 作用于当前草稿，GeneratePlan 生成 proposal 并支持 confirm/auto apply | Stage 2 |
| US-15 | 默认审查 agent 修改建议 | 已闭环 | confirm 模式和 pending proposal 已有 | Stage 1 回归 |
| US-16 | 切换自动应用模式 | 已闭环 | `202605300600` 交付；auto generate applies | Stage 1 回归 |
| US-17 | 接受或拒绝修改建议 | 已闭环 | proposal apply/reject API + UI | Stage 1 回归 |
| US-18 | 看到应用后的完整预览 | 已闭环 | proposal preview_markdown + UI 预览 | Stage 1 回归 |
| US-19 | 结构化 patch 应用修改 | 已闭环 | Stage 3 `patch_json.markdown_patch` 使用 `markdown_ast_v1`，支持 replace/append/replace section | Stage 3 |
| US-20 | patch 冲突不自动合并 | 已闭环 | Stage 3 replace_section 找不到 heading 时持久化为 `conflicted`，不创建 revision | Stage 3 |
| US-21 | 每次应用修改有版本记录 | 已闭环 | document_revisions + current_revision_id | Stage 1 回归 |
| US-22 | 从旧版本另存为新文档 | 已闭环 | recover/fork API smoke 通过；`202605301012` 浏览器 smoke 验证版本查看/对比 | Stage 1 |
| US-23 | 看到 agent 执行过程 | 已闭环 | Stage 4 trace endpoint/UI 展示 session、steps、patch、evidence；Stage 11 补 namespace chain | Stage 4 / Stage 11 |
| US-24 | 生成后回看 trace | 已闭环 | `GET /doc-creation/proposals/:id/trace` 可回看 proposal/session/steps/evidence refs | Stage 4 |
| US-25 | 关键事实和结论带引用 | 已闭环 | Stage 9 增强 `evidence_refs` 并在生成 markdown 中追加系统 provenance 脚注；citation smoke 覆盖 proposal/revision | Stage 9 |
| US-26 | 点击 citation chip 查看证据卡 | 已闭环 | Stage 9 前端 evidence 面板展示 citation badge、标题、摘要、来源字段和证据 ID | Stage 9 |
| US-27 | Markdown 保持脚注或链接引用 | 已闭环 | Stage 9 在 proposal preview 进入 patch 前写入 `[^wd-n]` 脚注，auto apply revision 保留脚注 | Stage 9 |
| US-28 | 图表以内联 Markdown 代码块进入文档 | 已闭环 | Stage 6 在 proposal/revision markdown 中写入带 `workbench-doc-diagram` marker 的 fenced code block | Stage 6 |
| US-29 | 高价值图表保存为图表资产 | 已闭环 | 新增 `POST /doc-creation/proposals/:id/diagrams`，从 proposal 图表块保存 `ai_generated` DiagramSet 和 v1 version | Stage 6 |
| US-30 | 发布到某个项目 Space | 已闭环 | Stage 5 新增 Workbench Doc publish API/UI，发布 smoke 覆盖 metadata/content/conflict/overwrite | Stage 5 |
| US-31 | 同一文档发布到多个项目 Space | 已闭环 | Stage 11 发布 smoke 验证同一 revision 发布到第二个 project Space，metadata document/revision 一致 | Stage 11 |
| US-32 | 成功文档泛化成模板 | 已闭环 | Stage 10 新增从 Workbench Doc 草稿/revision 创建 private document template + v1 version，并可在模板列表和 plan 中复用 | Stage 10 |
| US-33 | agent 移除模板敏感项目内容 | 已闭环 | Stage 10 提供 deterministic sanitize，清理 citation、diagram marker、UUID 等 Workbench Doc provenance；语义级 DLP 后置 | Stage 10 |
| US-34 | 创作计划保存为 preset | 已闭环 | 新增 `doc_creation_presets`、list/create/use/delete API 与 Workbench Doc 保存/套用 UI | Stage 7 |
| US-35 | Doc 专用 skill 在 Tack 可见 | 已闭环 | doc namespace skills seed + Tack badge/filter | Stage 1 回归 |
| US-36 | 按 namespace 管理 skill | 已闭环 | `skills.namespace` 模型、seed、Tack 过滤 | Stage 1 回归 |
| US-37 | 复制系统 doc skill 做私有定制 | 已闭环 | Stage 1 `CopySkill` 继承 source namespace，并有 `TestCopySkillInheritsDocumentNamespace` | Stage 1 |
| US-38 | 系统 skill 原件只读 | 已闭环 | Stage 1 `UpdateSkill` 拒绝 system visibility，并有 `TestUpdateSkillRejectsSystemVisibility` | Stage 1 |
| US-39 | 跨 namespace 调用 trace 可见 | 已闭环 | Stage 11 proposal `patch_json.namespace_chain` 展示 `doc`，图表引用场景展示 `doc` + `draw` | Stage 11 |
| US-40 | 文档级权限参与编辑 | 已闭环 | Stage 8 已实现 owner 管理协作者、viewer/commenter 只读、editor 可编辑、共享草稿列表、移除后访问失效，并通过 collab smoke 11/11 | Stage 8 |

## 实施决策矩阵

| 决策 | 当前状态 | 说明 | 阶段 |
| --- | --- | --- | --- |
| `/workbench/doc` 是创作工作台，不重复资产管理 | 已闭环 | 页面已是创作 UI | Stage 1 回归 |
| `/doc-collections` / `/diagram-sets` 职责保持 | 已闭环 | 未发现替代管理页逻辑 | 总回归 |
| 默认落 `creation-drafts` | 已闭环 | `CreationDraftsCollectionSlug` + ensure 逻辑 | Stage 1 回归 |
| `creation-drafts` collection 本体受保护 | 已闭环 | `202605301006` 已在 service 层拒绝删除并通过 doccollection/doccreation 目标测试 | Stage 1 |
| Prompt-first 确认计划后创建正式文档 | 已闭环 | CreatePlan 不创建正式文档；GeneratePlan 在确认后按 target 创建/修改草稿 | Stage 2 |
| Manual-first 写入标题/正文即创建草稿 | 已闭环 | `202605301012` 浏览器 smoke 验证干净用户空状态输入；API smoke 验证正文保留 | Stage 1 |
| Live 编辑默认不启用协同 | 已闭环 | 当前无 doc collab live | Stage 1 回归 |
| 当前文档存在时 prompt 作用于当前文档 | 已闭环 | plan target_document_id | Stage 1 回归 |
| proposal pipeline | 已闭环 | proposal apply/reject/revision 与 markdown_ast_v1 patch 已通过 API smoke 和单测 | Stage 3 |
| proposal 操作集 replace/append/replace section | 已闭环 | Stage 3 支持 `replace_document`、`append_section`、`replace_section` | Stage 3 |
| Markdown AST 主定位 + text diff 兜底 | 已闭环 | Stage 3 `markdown_patch` 作为结构化 Markdown patch contract；旧 proposal fallback preview | Stage 3 |
| 冲突标记 conflicted，不自动 merge | 已闭环 | Stage 3 conflict 不自动 merge，不生成 revision | Stage 3 |
| 版本查看/对比/恢复/fork | 已闭环 | API smoke 覆盖 recover/fork；浏览器 smoke 覆盖“版本快照”和“对比当前版本” | Stage 1 |
| 文档模板一等模型且版本化 | 已闭环 | `document_templates` / `document_template_versions` | Stage 1 回归 |
| 系统模板只读选择器 | 已闭环 | system seed + listTemplates | Stage 1 回归 |
| `/doc-creation` 聚合 API | 已闭环 | handler/service 已存在 | Stage 1 回归 |
| `doc_creation_plans` 独立记录且 schema 校验 | 已闭环 | plan 独立持久化，并校验 UUID、source projects、template version、diagram set ids、plan_json 对象 | Stage 11 |
| Skill namespace | 已闭环 | 模型/seed/UI 存在 | Stage 1 回归 |
| Workbench Doc 只用 doc + allowlisted common | 已闭环 | Stage 2 固定 `doc_creation_agent` 作为 doc 主 skill；Stage 11 trace metadata 显示 namespace chain | Stage 11 |
| 跨 namespace trace | 已闭环 | Stage 11 `namespace_chain` 第一版覆盖 doc/draw 可见性；完整 graph 后置 | Stage 11 |
| web_policy 预留但不执行搜索 | 已闭环 | `web_policy` 字段存在；搜索未执行 | Stage 4/后续搜索 |
| 自动发现项目后置 | 后置边界 | 原 PRD 明确 MVP 不实现自动发现项目；当前支持手动多项目来源 | 后续 |
| 发布 Space 后置 | 已闭环 | Stage 5 已实现 Workbench Doc 发布当前 revision 到 Space，metadata 保留 document/revision/proposal/session provenance | Stage 5 |
| Doc/Draw 联动后置 | 已闭环 | Stage 6 已支持内联图表块、保存 proposal 图表为 DiagramSet 资产并复用 | Stage 6 |
| collaborators 模型预留 | 已闭环 | Stage 8 已接入 doccreation 权限服务、协作者管理 API 和 Workbench Doc UI | Stage 8 |
| preset 预留 | 已闭环 | Stage 7 已提供私有 owner-only preset 模型、API、UI 与专项 smoke | Stage 7 |

## 测试决策矩阵

| 测试决策 | 当前覆盖 | 缺口 | 阶段 |
| --- | --- | --- | --- |
| API 测试覆盖创建、计划、proposal apply/reject、revision | 已闭环 | doccreation Go tests + API smoke 24/24 持续通过 | Stage 11 |
| 数据层覆盖 revision 链、current pointer、base conflict、system collection | 已闭环 | Stage 1/3 单测和 smoke 覆盖 collection 保护、recover/fork、conflict | Stage 3 |
| Skill 测试覆盖 namespace seed/filter/system readonly/copy inherit | 已闭环 | Stage 1 `go test ./pkg/agent` 覆盖 copy inherit 和 system readonly | Stage 1 |
| 前端测试三栏、Live 草稿、proposal、冲突 | 已闭环 | Browser smoke 覆盖 manual-first、草稿选择、版本快照、版本对比；conflict 由后端专项覆盖 | Stage 11 |
| 权限测试 owner-only + collaborator role 预留 | 已闭环 | Stage 8 单测与 `workbench-doc-collab-smoke.mjs` 覆盖 viewer/editor/owner 权限边界 | Stage 8 |
| Agent 流程 prompt-first、无项目、多项目、steps | 已闭环 | Stage 2 runner contract、Stage 4 trace、API smoke 与 Draw/publish/citation/template smoke 覆盖 | Stage 11 |
| 模板测试 list/get、版本锁定 provenance | 已闭环 | Stage 10 template smoke 与 Stage 11 template recommendation 覆盖 list/use/provenance | Stage 11 |
| 回归 `/doc-collections`、`/diagram-sets`、`/space`、`/tack` | 已闭环 | doccollection tests、Draw smoke、Space publish smoke、skill governance tests 均已通过 | Stage 11 |

## 下一阶段入口：Stage 1

Stage 1 应从标准化当前 MVP 开始，具体任务建议为：

1. 建立并执行 Tack namespace / skill copy readonly 专项回归。
2. 建立并执行 MVP 总回归：Doc Creation API、Workbench Doc UI、Tack namespace、Doc Collections 回归。
3. 更新本矩阵，把 Stage 1 结果回填为“已闭环”或保留缺口。

## 2026-05-30 Stage 1 skill governance 闭环记录

- US-37：已闭环。`CopySkill` 现在显式继承 source skill 的 `namespace`，系统 `doc` skill 复制后保持 `namespace = doc`，并通过 `TestCopySkillInheritsDocumentNamespace` 固定。
- US-38：已闭环。`UpdateSkill` 拒绝 `visibility = system` 的 skill 已补 `TestUpdateSkillRejectsSystemVisibility` 回归测试，确认直接 update 不会改写原记录。
- 验证：`/usr/local/go/bin/go test ./pkg/agent` 通过。
- Stage 1 下一步：执行 MVP 总回归，确认手写草稿、creation-drafts 保护、版本查看/对比/recover/fork、skill governance 在当前阶段整体闭环。

## 2026-05-30 Stage 1 MVP 总回归闭环记录

- Stage 1 状态：已闭环。
- 覆盖项：手写优先、creation-drafts collection 保护、版本查看/对比/recover/fork、doc skill copy namespace 继承、system skill readonly。
- 后端验证：`go test ./pkg/agent ./pkg/api/doccollection ./pkg/api/doccreation` 通过。
- 前端验证：`cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- 独立栈验证：`docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend` 与 `up -d server frontend` 通过，健康检查 `api=200 web=200`。
- API smoke：`pass=24 fail=0 total=24`。
- 浏览器 smoke：manual-first 空态、草稿选择、版本快照、版本对比均通过。
- 下一阶段：Stage 2 真实 Doc Agent 生成链路。

## 2026-05-30 Stage 2 真实 Doc Agent 生成链路闭环记录

- Stage 2 状态：后端标准闭环。
- 已完成：`GeneratePlan` 支持真实 Doc Agent runner；agent runtime 可用时启动 `doc_creation_agent` session，proposal 使用 agent result 作为 preview，并写入 `session_id`。
- 已完成：新增 `RunSkillGlobal`，支持无单一 project 的 document skill session，满足无项目/跨项目创作场景。
- 已完成：apply proposal 后 revision 继承 proposal `session_id`，后续 trace 可以从 revision/proposal 回到 agent session/steps。
- 已完成：router 在 agent engine 可用时注入 `NewEngineDocAgentRunner`；无 agent runtime 时保留透明 rule-based fallback，不伪造 `session_id`。
- 验证：`go test ./pkg/api/doccreation ./pkg/agent` 通过。
- 独立栈验证：server 重建并重启通过；API smoke `pass=24 fail=0 total=24`；浏览器 smoke 通过。
- 验证边界：本机 smoke 栈没有完整 agent runtime/LLM，真实外部 LLM live run 未执行；生产路径由 fake runner contract test + `RunSkillGlobal` engine test 覆盖。
- 下一阶段：Stage 3 proposal/Markdown AST patch。

## 2026-05-30 Stage 3 proposal / Markdown AST patch 闭环记录

- Stage 3 状态：已闭环。
- 已完成：`patch_json` 新增 `markdown_patch`，格式为 `markdown_ast_v1`。
- 已完成：支持 `replace_document`、`append_section`、`replace_section` 三种结构化操作。
- 已完成：apply proposal 时优先按 `markdown_patch` 应用；无 `markdown_patch` 的旧 proposal 继续 fallback 到 `preview_markdown`。
- 已完成：`replace_section` 找不到目标 heading 时返回 `ErrProposalConflict`，并将 proposal 持久化为 `conflicted`，不生成 revision。
- 验证：`go test ./pkg/api/doccreation` 通过。
- 独立栈验证：server 重建并重启通过；API smoke `pass=24 fail=0 total=24`；浏览器 smoke 通过。
- 下一阶段：Stage 4 trace / evidence / citation。

## 2026-05-30 Stage 4 trace / evidence / citation 闭环记录

- Stage 4 状态：第一版已闭环。
- 已完成：新增 `GET /doc-creation/proposals/:id/trace`，按 proposal ownership 返回 proposal、agent session、agent steps、evidence refs。
- 已完成：无 `session_id` 的 fallback proposal 返回 `session=null`、`steps=[]`，不伪造 trace。
- 已完成：Workbench Doc 右栏接入 trace query，展示 agent session、steps、patch 状态、generated_by、evidence refs。
- 已完成：evidence refs 可点击查看原始 JSON，作为 citation drill-down 第一版。
- 验证：`go test ./pkg/api/doccreation` 通过；`cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- 独立栈验证：server/frontend 重建并重启通过；API smoke `pass=24 fail=0 total=24`；浏览器 smoke 通过；trace endpoint 专项 smoke 通过。
- 下一阶段：Stage 5 Space 发布。

## 2026-05-30 Stage 5 Space 发布闭环记录

- Stage 5 状态：已闭环。
- 已完成：新增 `POST /doc-creation/drafts/:id/publish`，由 Doc Creation service 校验草稿、revision、proposal ownership 后发布到指定 project Space。
- 已完成：Space service 新增 generated markdown 发布入口，固定 `source_kind=generated`，支持同路径 conflict 与 overwrite。
- 已完成：Space metadata 写入 `source=workbench_doc`、`document_id`、`document_revision_id`、`proposal_id`、`agent_session_id`、`published_at`。
- 已完成：Workbench Doc 右栏新增“发布到 Space”面板，可输入 project id、path、visibility，并选择是否覆盖同路径。
- 已完成：新增 `scripts/workbench-doc-publish-smoke.mjs`，覆盖真实 API 发布、metadata、content、409 conflict、overwrite。
- 验证：`go test ./pkg/api/doccreation ./pkg/api/space` 通过；`cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- 独立栈验证：server/frontend 重建并重启通过；实际端口健康检查 `api=200 web=200`；Doc Creation API smoke `pass=24 fail=0 total=24`；Workbench Doc browser smoke 通过；发布专项 smoke `pass=21 fail=0 total=21`。
- 下一阶段：Stage 6 Doc/Draw 联动。

## 2026-05-30 Stage 6 Doc/Draw 联动闭环记录

- Stage 6 状态：已闭环。
- 已完成：选中的 diagram set 会进入 proposal/revision markdown，格式为带 `workbench-doc-diagram` marker 的 fenced code block。
- 已完成：`diagram_usages` 扩展记录 diagram set name、engine、source_kind、latest_version_no。
- 已完成：新增 `POST /doc-creation/proposals/:id/diagrams`，从 proposal 图表块保存 `source_kind=ai_generated` 的 DiagramSet 与 v1 DiagramSetVersion。
- 已完成：修正 DiagramSet create ownership，用户/AI 资产均写 `owner_id`，保存后的图表可继续被 Workbench Doc 作为 diagram set 输入复用。
- 已完成：Workbench Doc evidence 面板展示图表代码块，并提供“保存为图表资产”动作；资产后续仍由 `/diagram-sets` 管理。
- 验证：`go test ./pkg/api/doccreation ./pkg/api/diagramset` 通过；`cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- 独立栈验证：server/frontend 重建并重启通过；健康检查 `api=200 web=200`；Doc Creation API smoke `pass=24 fail=0 total=24`；Workbench Doc browser smoke 通过；Stage 5 发布专项 smoke `pass=21 fail=0 total=21`；Stage 6 Doc/Draw 专项 smoke `pass=14 fail=0 total=14`。
- 下一阶段：Stage 7 创作 preset 保存和复用。

## 2026-05-30 Stage 7 创作 preset 闭环记录

- Stage 7 状态：已闭环。
- 已完成：新增 `DocCreationPreset` / `doc_creation_presets`，通过 AutoMigrate 创建独立表。
- 已完成：新增 `GET /doc-creation/presets`、`POST /doc-creation/presets`、`POST /doc-creation/presets/:id/use`、`DELETE /doc-creation/presets/:id`。
- 已完成：支持从现有 plan 保存 preset，从 preset 创建新的 draft plan，并更新 `last_used_at`。
- 已完成：Workbench Doc 右栏新增“创作 preset”保存/套用入口。
- 已完成：owner-only 权限、同名拒绝、删除、套用后继续 confirm/generate 均有测试或 smoke 覆盖。
- 验证：`go test ./pkg/api/doccreation` 通过；`cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- 独立栈验证：server/frontend 重建并重启通过；健康检查 `api=200 web=200`；Doc Creation API smoke `pass=24 fail=0 total=24`；Workbench Doc browser smoke 通过；Stage 5 发布专项 smoke `pass=21 fail=0 total=21`；Stage 6 Doc/Draw 专项 smoke `pass=14 fail=0 total=14`；Stage 7 preset 专项 smoke `pass=12 fail=0 total=12`。
- 下一阶段：Stage 8 文档协作者权限边界。

## 2026-05-30 Stage 8 文档协作者权限边界闭环记录

- Stage 8 状态：已闭环。
- 已完成：新增草稿协作者 list/add/remove API，owner 可管理协作者。
- 已完成：草稿列表、读取与编辑路径接入 `document_collaborators`；viewer/commenter 只读，editor 可编辑。
- 已完成：Workbench Doc 右侧面板新增协作者管理入口，支持通过 user id 添加 viewer/commenter/editor/owner 并移除。
- 已完成：协作者冒烟脚本新增 429 退避重试，避免完整回归套件连续注册用户时被公开 auth 限流误判为业务失败。
- 验证：`go test ./pkg/api/doccreation` 通过；`cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- 独立栈验证：server/frontend 重建并重启通过；健康检查 `api=200 web=200`；Doc Creation API smoke `pass=24 fail=0 total=24`；Workbench Doc browser smoke 通过；Stage 5 发布专项 smoke `pass=21 fail=0 total=21`；Stage 6 Doc/Draw 专项 smoke `pass=14 fail=0 total=14`；Stage 7 preset 专项 smoke `pass=12 fail=0 total=12`；Stage 8 collab 专项 smoke `pass=11 fail=0 total=11`。
- 边界：邀请链接、评论线程、实时协同编辑、Doc Agent proposal apply 多人审计不在 Stage 8；如 PRD 要求继续补齐，需要后续阶段单独设计。
- 下一阶段：Stage 9 总 PRD 缺口收敛，优先处理 citation、template generalization、模板推荐解释、多目标发布验收与跨 namespace trace。

## 2026-05-30 Stage 9 citation/export 闭环记录

- Stage 9 状态：已闭环。
- 已完成：`generationEvidenceRefs` 输出 citation card 字段，包括 `citation_id`、`label`、`title`、`summary`、`reference`，并保留原有 provenance id 字段。
- 已完成：proposal preview 在进入 Markdown patch 前追加 `## 引用与证据` 与 `[^wd-n]` 脚注，auto apply 后 revision markdown 保留 citation。
- 已完成：Workbench Doc evidence 面板展示 citation badge、标题、摘要、来源字段和证据 ID，不再只显示原始 JSON。
- 已完成：新增 `scripts/workbench-doc-citation-smoke.mjs`，覆盖 proposal markdown、trace evidence refs、revision markdown 的 citation 保留。
- 验证：`go test ./pkg/api/doccreation` 通过；`cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过；citation smoke 语法检查通过。
- 独立栈验证：server/frontend 重建并重启通过；健康检查 `api=200 web=200`；Doc Creation API smoke `pass=24 fail=0 total=24`；Workbench Doc browser smoke 通过；Stage 5 发布专项 smoke `pass=21 fail=0 total=21`；Stage 6 Doc/Draw 专项 smoke `pass=14 fail=0 total=14`；Stage 7 preset 专项 smoke `pass=12 fail=0 total=12`；Stage 8 collab 专项 smoke `pass=11 fail=0 total=11`；Stage 9 citation 专项 smoke `pass=12 fail=0 total=12`。
- 边界：citation 表示系统 provenance，不代表真实联网搜索或外部事实校验。
- 下一阶段：Stage 10 模板泛化与敏感内容清理，覆盖 US-32 / US-33。

## 2026-05-30 Stage 10 模板泛化与敏感内容清理闭环记录

- Stage 10 状态：已闭环。
- 已完成：新增 `POST /doc-creation/drafts/:id/templates`，从 owner 草稿或 revision 创建 private `DocumentTemplate` 与 v1 `DocumentTemplateVersion`。
- 已完成：模板正文首个 H1 泛化为 `# {{ title }}`，并写入 `variables_schema` 与 `sample_context`。
- 已完成：deterministic sanitizer 清理 Workbench Doc citation section、footnote、inline citation marker、diagram marker，并把 UUID 替换成 `{{ project_or_asset_id }}`。
- 已完成：Workbench Doc 控制面板新增“保存为模板”入口，默认开启清理；成功后刷新模板列表并选中新模板版本。
- 已完成：新增 `scripts/workbench-doc-template-smoke.mjs`，覆盖模板创建、脱敏、模板列表可见和 plan 使用新模板。
- 验证：`go test ./pkg/api/doccreation` 通过；`cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过；template smoke 语法检查通过。
- 独立栈验证：server/frontend 重建并重启通过；健康检查 `api=200 web=200`；Doc Creation API smoke `pass=24 fail=0 total=24`；Workbench Doc browser smoke 通过；Stage 5 发布专项 smoke `pass=21 fail=0 total=21`；Stage 6 Doc/Draw 专项 smoke `pass=14 fail=0 total=14`；Stage 7 preset 专项 smoke `pass=12 fail=0 total=12`；Stage 8 collab 专项 smoke `pass=11 fail=0 total=11`；Stage 9 citation 专项 smoke `pass=12 fail=0 total=12`；Stage 10 template 专项 smoke `pass=11 fail=0 total=11`。
- 边界：本阶段是规则化 sanitizer，不承诺完整企业 DLP 或 LLM 语义级脱敏。
- 下一阶段：Stage 11 收敛仍未闭环的模板推荐解释、多目标发布验收、跨 namespace trace，以及总矩阵状态复核。

## 2026-05-30 Stage 11 最终缺口收敛闭环记录

- Stage 11 状态：已闭环。
- 已完成：`CreatePlan` / `UpdatePlan` 自动写入 `plan_json.template_recommendation`，包含推荐模板、版本、理由、来源和 selected 状态。
- 已完成：Workbench Doc 当前计划面板展示模板推荐理由。
- 已完成：proposal `patch_json` 写入 `namespace_chain`，默认 `doc`，存在图表引用时追加 `draw`；trace/evidence 面板展示 namespace badge。
- 已完成：发布 smoke 扩展为同一 revision 发布到两个不同 project Space，并校验 metadata document/revision 一致。
- 已完成：canonical PRD 矩阵顶部用户故事、实施决策和测试决策已按 Stage 1-11 结果回填。
- 验证：`go test ./pkg/api/doccreation` 通过；`cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过；publish smoke 语法检查通过。
- 独立栈验证：server/frontend 重建并重启通过；健康检查 `api=200 web=200`；Doc Creation API smoke `pass=24 fail=0 total=24`；Workbench Doc browser smoke 通过；发布专项 smoke `pass=25 fail=0 total=25`；Stage 6 Doc/Draw 专项 smoke `pass=14 fail=0 total=14`；Stage 7 preset 专项 smoke `pass=12 fail=0 total=12`；Stage 8 collab 专项 smoke `pass=11 fail=0 total=11`；Stage 9 citation 专项 smoke `pass=12 fail=0 total=12`；Stage 10 template 专项 smoke `pass=11 fail=0 total=11`。
- 最终边界：自动发现项目、联网搜索、评论线程、多人实时协同和完整 `agent_trace_events` execution graph 保持后置，不属于 Issue #30 本轮代码闭环的阻塞项。
- 闭环结论：Issue #30 对应 Workbench Doc PRD 已达到标准代码闭环，可进入总交付与人工验收。
