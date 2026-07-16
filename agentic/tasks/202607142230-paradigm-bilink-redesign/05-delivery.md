# 05 交付总结：范式体系推倒重做（设计定案 + UI 走查 + S1 后端骨架）

- **task-id**：202607142230-paradigm-bilink-redesign
- **任务级别**：P
- **阶段状态**：设计定案已闭环；UI/UX 走查已验收；**S1 已完全闭环**（04 §4，冒烟 10/10）；**S2a 已完全闭环**——四批合 main、0135 部署、真实 LLM 端到端（500 系统范式）、验收根治毒资产成本泄漏（MaxAttempts=5）、用户成本裁决落地（backfill 开关）、ST smoke 门禁过、最终冒烟 7/7（04 §6.5）；**S2b 前端已闭环**——灵魂条/详情页/货架五批合前端 main 并部署，gate 全绿（ST smoke 4/4），frontend-verify 真实栈截图验收 7/8 ✅（抽屉 in-situ 留 S4 补，见前端仓同名任务 04）；S3–S6 未开始

## 0. 前序阶段记录（2026-07-14/15）

1. **设计定案**：GOAL.md 原则七、CONTEXT.md「范式双链模型」词表簇、ADR 0033、本任务 01/02/03 全套（决议十条：双链模型 / 抽取公理 / 壳统一核放开 / 指导性参照 / 双选用器 / 两层落地等）。
2. **UI/UX 走查**（用户裁决 UI 先行）：六屏原型 `ui-prototype.html`，v1 通用壳被否决后按正式前端复刻壳（TopNavbar / HF 亮色 token / Source Sans Pro / full-bleed / Cody 球）放行。**变体定案**：灵魂面板 = 灵魂条（紧凑场景降级 chips 簇）；双选用器 = Composer-first（合参预览收编「参照中」chip，「浏览全部」模态作发现面）。已回写 03 §6.1 / §6.3，落选变体保留原型作回退。
3. **实施分工**（用户裁决）：Claude 方案/设计/评审/验收；脏活派 codex（gpt-5.6-sol ultra）。S1 由 codex 实施、Claude 逐 diff review + 亲跑 gate 验收。

## 1. 需求与边界结论

本次仅交付统一范式的三表、后端 CRUD / 版本冻结 / 资产双链 API、owner 授权、OpenAPI 契约与单测。不实施自动抽取、hook、LLM、Market / Fork、旧数据迁移或前端，没有修改旧 `document_templates` / `diagram_templates` 路径。

## 2. 实施内容

1. 新增 `Paradigm` / `ParadigmVersion` / `ParadigmAssetLink` 三模型，列严格对齐定案；全部枚举为 typed const + 模型边界校验。
2. 双链落实三列唯一索引、`(asset_kind, asset_id)` 复合索引与 `paradigm_id` 索引。
3. 三模型同时进入全新库 `0100_gorm_automigrate` 清单与存量库 `0134_paradigm_bilink_tables` 幂等 AutoMigrate，避免 ledger 跳过已应用 0100 后新表不可达。
4. 新增 `pkg/api/paradigm/` 的 handler / service / repository / DTO 分层；手创 Create 固定 owner、`origin=user`、`visibility=private`、`source_meta={}`。
5. List 支持 `target_kind` / `origin` 结构化过滤；Update 仅放行四字段，system 出身的范式首次实际人工修改后置 `user_edited=true`。
6. FreezeVersion 在事务内锁定 owner 行后冻结当前 markdown，`version_no` 递增；Delete 在事务内清除链、版本与身份行。
7. CreateLink / DeleteLink / 反链 / 按资产查范式均 owner-scoped；CreateLink 同时确认范式与 codeset / document / diagram 资产归当前 owner。
8. 新增 11 条路由的 authz manifest 分类，授权地板由 322 上调到 333；OpenAPI 由 5 个 path 增至 11 个 path。
9. 提供 `rollback.sql`，下线路由并备份后可删除三张独立新表，同时撤销 0134 ledger 记录。

## 3. API 路由

| 方法 | 路由 | 用途 |
| --- | --- | --- |
| GET / POST | `/api/v1/paradigms` | List / Create |
| GET / PATCH / DELETE | `/api/v1/paradigms/:id` | Get / Update / Delete |
| GET / POST | `/api/v1/paradigms/:id/versions` | ListVersions / FreezeVersion |
| GET / POST | `/api/v1/paradigms/:id/links` | ListLinksByParadigm / CreateLink |
| DELETE | `/api/v1/paradigms/:id/links/:linkId` | DeleteLink |
| GET | `/api/v1/paradigms/by-asset?asset_kind=...&asset_id=...` | ListParadigmsByAsset |

## 4. 验证结果

- 模型、迁移、service 行为、跨 owner 隔离、授权路由门、OpenAPI 漂移与 race 定向回归全部 PASS。
- `make gate` 全绿：Go 版本同步、Workbench 命名冻结、OpenAPI、`go vet`、`golangci-lint` 0 issues、三二进制构建、全量单测与覆盖率棘轮均通过。
- 总覆盖率 46.2%，高于 45% floor；`pkg/api/paradigm` 在全门中的覆盖率为 43.4%。
- 按用户要求，未启动 Docker、未连接 live stack、未运行依赖型 migration replay；这是明确的验证边界，不是假绿。

## 5. 后续切片

S2 文章/图自动抽取、S3 codeset 八件套、S4 双选用器与注入、S5 手创/圈选/融合、S6 Market/迁移/退役均未提前实施。

## 6. 闭环结论

S1 后端骨架的功能与质量门已完成，无未解决设计疑义。codex 沙箱内 Git 元数据只读导致其无法 commit 的阻塞，已由 Claude 在验收后解决：逐 diff review（模型保真 / 授权面 / origin 伪造面全过）+ 亲跑 `make gate` 全绿，按模型迁移 / API 域 / 任务文档三批提交（28a4f28 / f66548a / 6c7cfc7）并 ff 合入 main。Claude 验收中登记的一条 S2 收紧项：CreateLink 目前允许客户端传 `link_origin=auto`，自动管道落地时应收窄为服务端专用。部署与真实端点症状级验证见 04 后续补录。

## 7. S2a 后端自动抽取交付补录（2026-07-15）

### 7.1 范围与实施

本次在 S1 双链骨架上闭环 document / diagram 后端自动抽取：

1. 新增独立 `paradigm_extraction_jobs`，严格保留八列与五终态；局部唯一索引保证同资产最多一条 pending/processing。模型同时注册 0100 与 0135 幂等补建迁移，`rollback.sql` 已增补回滚表与 ledger。
2. 新增 `pkg/paradigmextraction` 的 Queue / Extractor / Dispatcher：创建点入队 + 定时 backfill；严格 JSON/五分节/证据链解析；无半成品事务落库；无 system 自动范式时 Create + auto 链，未人工编辑时先 FreezeVersion 再更新，已人工编辑时记 `skipped_user_edited`。
3. DiagramSet 手创/AI/Fork、DocCollection 手创/Space 新建/Fork、DocCreation 手创/历史 Fork/plan 隐式物化均在创建成功点 best-effort 入队；既有 Space 文档与所有 Update/Save 路径不重复触发。
4. Router 无条件构造管道并交由 `StartBackgroundTasks(ctx)` 统一启停。LLM 未配置不 panic，任务失败且由 backfill 可重试。
5. 公开 CreateLink 已禁止 `link_origin=auto`（HTTP 400）；现有 by-asset 路由新增 `extraction: {status,error?} | null`，不增 HTTP path、不改 authz manifest。
6. 独立复核后收紧两个边界：dispatcher 逐条 claim 后立即 heartbeat；自动更新只跟随服务端 `auto` 链，不覆盖用户手动关联的其他 system 范式。provider 原始错误也不进入公开状态或日志。

### 7.2 明确未做

未实施 codeset 八件套抽取、前端灵魂条、Market/旧表迁移、`user_edited=true` 的草稿确认流；未触碰 Docker/live stack/`./.data*`，未落盘任何 LLM 凭证。

### 7.3 验证与闭环

- fake CompletionProvider 覆盖 document/diagram 成功、解析 fail-closed、同 job 幂等、更新前冻结、user edited skip、资产中途变更、LLM 未配置可重试、lease 与错误脱敏。
- 模型/迁移、三类创建触发、API/OpenAPI、race 与 integration-tag 编译均 PASS。
- 完整 `make gate` PASS：`golangci-lint` 0 issues，三二进制构建成功，全量测试成功，总覆盖率 46.6% ≥ 45%。
- 真 PostgreSQL replay 与真 LLM 症状冒烟因本次明确禁止 Docker/live 而未执行，已如实登记于 04 §6.3，不影响本地代码与门禁闭环。

S2a 实施无未解决设计疑义；本节是对文档首部「S2–S6 未开始」旧阶段状态的后续补录，不重写历史记录。

### 7.4 交付状态与待执行提交批次

功能、测试与 gate 已闭环；Git 提交因 worktree 元数据在沙箱中只读而未闭环。暂存区为空，工作树完整，未 push。获得 Git dir 写权限后应依次执行：

1. 模型/迁移：`internal/models/paradigm_extraction_job*`、`internal/bootstrap/migrate_paradigm_extraction_jobs.go`、`internal/migrate/{registry.go,registry_test.go,replay_integration_test.go}`、`rollback.sql`；commit 摘要 `feat(paradigm): 新增自动抽取任务表与迁移`。
2. 管道/触发：`pkg/paradigmextraction/`、DiagramSet/DocCollection/DocCreation 的 service 与 hook 测试、`pkg/api/router.go`；commit 摘要 `feat(paradigm): 接通文档与图集自动抽取`。
3. API/契约：`pkg/api/paradigm/`本轮变更与 `api/openapi.yaml`；commit 摘要 `feat(paradigm): 暴露抽取状态并收紧自动链`。
4. 任务文档：01/02/04/05/commands；commit 摘要 `docs(paradigm): 闭环 S2a 自动抽取交付`。

四批均必须使用 footer `task: 202607142230-paradigm-bilink-redesign`，提交后不 push。

## 8. S5a 手创/融合草稿与 Create 扩展交付（2026-07-15）

### 8.1 需求、现状与设计闭环

本节严格执行 03 §15.2：在既有 owner-scoped `pkg/api/paradigm` 上增加两条不落库的 AI 草稿端点，并把既有 `POST /paradigms` 扩展为 user/fusion 出身与批量双链的原子保存。复用 S1 的资产 owner 校验/by-asset 多态映射，使用 S2a 同款 `generationruntime.CompletionProvider` 注入；不改三表、不动 S2a queue/MaxAttempts、不做前端、Market、迁移或符合度门禁。

### 8.2 实施内容

1. `POST /api/v1/paradigms/draft`：接受 `target_kind`、可选 `source_asset_refs:[{asset_kind,id}]`、`intent` 与 diagram 可选 `engine`；源/intent 至少一个。document 取 markdown/content、diagram 取源码+engine、codeset 优先取项目画像摘要（无画像才回退元数据）。响应 `{title,summary,body_markdown,applicability,engine?}`，不落库。
2. `POST /api/v1/paradigms/fuse/draft`：至少两个 owner-owned 且同 `target_kind` 的范式，LLM 按各类型分节骨架融合并要求冲突标注；响应草稿、`source_paradigm_ids` 与源双链去重并集 `inherited_asset_links`，不落库。
3. 草稿输出采用严格 JSON + 精确分节解析，任一 provider 缺失、调用失败、空结果、未知字段、前置 metadata 或分节异常均 fail-closed；provider 未配置经 handler 返回 503，不 panic，也不记录凭证。
4. `POST /api/v1/paradigms` 新增可选 `origin:user|fusion`（默认 user，拒 system）、`asset_links:[{asset_kind,id,link_origin}]`（仅 manual/fusion-inherit，拒 auto）及 `source_paradigm_ids`（fusion 溯源）。身份行、逐个 owner 校验和去重后的双链在同一事务完成；fusion 的 source meta 固定为 `source_paradigm_ids`，不接收任意客户端 JSON。
5. Router 将动态 runtime CompletionProvider 注入范式 service；OpenAPI 新增两条路径和完整 request/response schema，授权 manifest 将两条路径均标为 owner，路径地板 19 → 21。
6. 新增 `drafting.go` 与行为测试，覆盖源资产/intent、codeset 画像、越权、engine、503/解析 fail-closed、链并集、跨 owner、异 kind、fusion source meta、批量事务与 system/auto 拒绝。

### 8.3 新端点与保存契约

| 方法 | 路径 | 成功响应 | 关键拒绝 |
| --- | --- | --- | --- |
| POST | `/api/v1/paradigms/draft` | 200 草稿（不落库） | 400 输入/engine；404 越权资产；503 未配置 LLM |
| POST | `/api/v1/paradigms/fuse/draft` | 200 草稿 + source IDs + 继承链并集（不落库） | 400 少于两项/异 kind；404 越权范式；503 未配置 LLM |
| POST | `/api/v1/paradigms` | 201 identity row | 400 system/auto/非法来源；404 任一批量资产或融合来源越权；失败时整体回滚 |

### 8.4 验证、交付状态与疑义

- `go test ./pkg/api/paradigm -count=1 -v`、authz gate、OpenAPI drift、race、vet、lint 和 `make gate` 均 PASS；最终完整 gate 串行执行且未用截断管道，总覆盖率 47.7% ≥ 45% floor。
- 没有 Docker/live stack/真实 LLM 验证，这是用户明确限制；结论只覆盖本地单测和质量门，不声称部署症状已验收。
- 已按要求尝试按“草稿端点 / Create 扩展 / 文档”三批提交，但首次 `git add` 即无法在 worktree Git 元数据目录创建 `index.lock`（sandbox 外只读路径）；暂存区保持为空，未产生 commit 或 push。取得 Git metadata 写权限后，三批 commit 的 footer 均为 `task: 202607142230-paradigm-bilink-redesign`，仍不 push。
- **未解决设计疑义：无。**diagram 草稿响应包含可选 `engine`、fusion Create 接受 `source_paradigm_ids`，是把 §15.2 已定的引擎继承与融合出身溯源显式传递至保存步骤的必要契约字段。

## 9. S3a 后端：codeset 逆向设计态两跳管道（2026-07-15）

### 9.1 交付内容

1. 新增 `pkg/codesetreverse`：从 project 行派生 owner，读取 Space 文件并调用既有图谱 insights/community/catalog API；八件套先完整合成于内存，任一合成失败零文件发布。成功后以固定 `逆向设计态/01-需求定位.md` … `08-UIUX设计.md` 及 metadata/front-matter 覆写发布，再从八件套二跳抽取 7 节 codeset 范式。
2. 新增范式 service 的**无 HTTP handler**系统管道入口：只接受 codeset 的 system+auto 身份，创建或更新唯一管道自有链，更新时冻结旧正文；公开 `CreateParadigm` 继续拒绝 `origin=system` 和 `link_origin=auto`。人工编辑的系统范式返回 skipped，不覆盖用户劳动。
3. `pkg/paradigmextraction` 现接受 codeset，按 asset kind 分流至 S3a；新增 `analysis.completed` durable event subscriber，在 generation worker 异步入队，未改分析 worker 热路径。API 后台 dispatcher 和 generation worker 都完成 Space/图谱/二跳装配。
4. 存量成本护栏拆分：document/diagram 沿用原开关；codeset 仅当 `CS_PARADIGM_CODESET_BACKFILL_DISABLED=false` 时 backfill，默认关闭。自然分析完成事件始终可入队。
5. 新增成功、固定路径幂等覆写、≥5 证据阈值、LLM fail-closed、订阅 malformed payload、管道身份/版本/人工编辑等单测，并更新既有 queue 断言。

### 9.2 闭环结论与剩余项

- 03 §16 的四项裁决均已落实；第一次停手请裁的原因、结论和恢复依据已在 03 §16 与 04 §9.1 留痕。
- 本地定向回归与完整 `make gate` 均已通过；gate 首轮仅出现 `pkg/sandbox` 的机器资源 flake，隔离重跑 PASS 后第二轮完整 gate exit 0（覆盖率 47.8% ≥ 45%）。已依约尝试首批本地 commit，但 Git worktree 元数据在沙箱外为只读，无法创建 `index.lock`；暂存区为空、未产生 commit 或 push。取得 Git 元数据写权限后，建议按「`pkg/codesetreverse` + paradigm 内部入口」→「队列/dispatcher/API/worker」→「任务文档」三批提交，footer 均为 `task: 202607142230-paradigm-bilink-redesign`，不 push。
- 未解决设计疑义：无。真实 LLM/真实部署的三 codeset 症状级验收是后续环境步骤，未以单测替代。
