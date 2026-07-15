# 05 交付总结：范式体系推倒重做（设计定案 + UI 走查 + S1 后端骨架）

- **task-id**：202607142230-paradigm-bilink-redesign
- **任务级别**：P
- **阶段状态**：设计定案已闭环；UI/UX 走查已验收；**S1 已完全闭环**——实现合入 main（28a4f28 / f66548a / 6c7cfc7）、已部署（0134 迁移落库）、真实边缘端点症状级冒烟 10/10 全过（见 04 §4）；S2–S6 未开始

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
