# 03 方案设计

## 已确认约束

1. **版本化范式引用使用版本 id**
   - `@writing_paradigm` 等版本化范式的 canonical id 是版本 id，例如 `document_template_versions.id`。
   - 旧 template id 只作为兼容输入处理，不能继续作为新调用面的主语义。

2. **Fork-first 允许平台资源例外**
   - `@` 引用继续坚持 owner-scoped + Fork-first。
   - 平台 `system` Skill / writing paradigm / diagram paradigm 与 builtin DiagramSet 是例外，可直接引用。
   - 第三方 public 资产仍必须先 Fork，不能直接作为 Composer Context Resolution 的 Reference 指针。

3. **后端共享 Module 是 Seam**
   - Composer Context Resolution 的 Seam 放在后端共享 Module。
   - 前端 Composer 仍只负责候选、chip、结构化 `{kind,id,label}` 负载。
   - `drawchat`、Cody / code-agent、Doc Workbench 都只做 Adapter，不再各自解释 `kind/id`、可见性、预算或命令 Skill prompt。

4. **解析结果必须结构化**
   - Composer Context Resolution 不直接产出单一 prompt 文本。
   - Module 产出结构化解析结果，至少能表达 inline blocks、handle references、Plan field effects、command prompt、dropped references、budget metadata。
   - 各 Adapter 再把结构化结果渲染成 draw prompt / agent query / Doc Workbench Plan 字段。

5. **依赖归属与测试保留面**
   - 共享 Module 可以直接依赖 `gorm.DB` 和 `internal/models`，数据库查询按 local-substitutable 依赖处理，用 SQLite/GORM 测试覆盖。
   - 候选列表 fetcher 保持现状，不并入 Composer Context Resolution；本 Module 只处理已提交的 `{kind,id,label}` 与 `/` command。
   - 现有 drawchat / agent / doccreation 的 resolver unit tests 迁移成 Module Interface 测试，覆盖等价后删除旧浅测试。

6. **实现切片顺序**
   - 先建立共享 Module 和 Module Interface 测试，但暂不迁 surface 调用。
   - 再迁 Cody / code-agent，因为它们已经在 `pkg/agent` 内有最完整的 resolver 语义，且不需要 Draw SSE inspector 兼容。
   - 然后迁 Draw，把 inspector event 留在 Draw Adapter 中，只从结构化结果派生 `resolve_reference` 事件。
   - 最后迁 Doc Workbench，把结构化结果中的 Plan field effects 接回 `CreatePlanRequest`，保留原 Plan 校验链。

## 候选方案对比

1. **只抽公共字符串 resolver**
   - 优点：迁移代码量小。
   - 缺点：无法服务 Doc Workbench 的 Plan field effects，Deletion test 失败；删掉它后复杂度会重新散回各 surface。
   - 结论：不采用。

2. **新增 DB-free repository Interface**
   - 优点：理论上更容易替换存储。
   - 缺点：当前可替换需求不真实，会引入大量浅 Adapter；用户已确认 `gorm.DB` 和 `internal/models` 可以作为 local-substitutable 依赖。
   - 结论：不采用。

3. **新增后端共享 Module，直接依赖 GORM，返回结构化 Result**
   - 优点：一个 Seam 同时覆盖 Cody / Draw / Doc 三种 Adapter；Interface 小，但 Implementation 集中处理版本、可见性、预算和 command prompt，具备 Depth。
   - 缺点：第一切片会先新增未接线代码，需要靠 Module Interface 测试保证后续迁移价值。
   - 结论：采用。

## 最终方案

新增 `pkg/composerctx` Module。它接收 `gorm.DB`、`userID`、`[]Reference` 和可选 `CommandInvocation`，返回结构化 `Result`。本切片不接入现有调用链，只建立可测试的 Interface。

`Result` 需要表达：

- `InlineBlocks`：可直接注入上下文的资源正文，例如 diagram set source、document markdown、paradigm body、markdown file body。
- `Handles`：不可 inline 的大资源句柄，例如 codeset 的 `project_id`。
- `PlanEffects`：Doc Workbench Adapter 后续需要的字段效果，例如 `source_project_ids`、`diagram_set_ids`、`document_template_version_id`。
- `Command`：按 `skill_slug` 解析出的可见 active skill prompt。
- `DroppedReferences`：不可见、非法 id、未知 kind、预算耗尽等被丢弃或省略的引用原因。
- `Budget`：单项预算、总预算、已使用字符数与是否触顶。

## 解析规则

- `codeset`：必须为当前用户自有 Project；输出 handle，并追加 `PlanEffects.SourceProjectIDs`。
- `diagram_set`：允许当前用户自有或平台 builtin；输出 inline block，并追加 `PlanEffects.DiagramSetIDs`。
- `document`：必须属于当前用户拥有的 DocumentCollection；输出 markdown inline block。
- `writing_paradigm`：canonical id 为 `document_template_versions.id`；允许 current owner 或 system；旧 `document_templates.id` 只作为兼容输入，命中后返回实际 version id 到 `PlanEffects.DocumentTemplateVersionID`。
- `diagram_paradigm`：canonical id 为 `diagram_template_versions.id`；允许 current owner 或 system；旧 `diagram_templates.id` 作为兼容输入。
- `file`：支持 Project Space markdown file id，必须属于当前用户，输出当前版本正文。
- `symbol`：当前后端没有统一可水合语义，本切片保留 kind 常量并以 unsupported dropped reference 表达，不伪造内容。
- `/` command：只按 active 且 system 或 owner 可见的 `skill_slug` 读取 prompt；`builtin` 保留给 Adapter 或前端处理。

## 实施切片

1. 补齐本任务 A 级文档：需求、现状、方案、验证、交付与命令记录。
2. 新增 `pkg/composerctx` 的类型与解析 Implementation。
3. 新增 SQLite/GORM Module Interface 测试，覆盖关键 kind、可见性、版本兼容、预算和 command prompt。
4. 跑新增 Module 测试与旧 `pkg/agent` resolver 测试，确认未影响现有 Implementation。
5. 更新验证与交付文档，提交本切片。

## 兼容性与回滚

- 本切片不迁移调用链，因此运行时行为应保持不变。
- 若发现设计不合适，回滚只需删除 `pkg/composerctx` 和新增测试；旧 resolver 仍是线上路径。
- 后续迁移必须逐个 Adapter 接入，不能一次性删除旧 resolver。

## 验证方案

- `go test ./pkg/composerctx`
- `go test ./pkg/agent`
- `git diff --check`
