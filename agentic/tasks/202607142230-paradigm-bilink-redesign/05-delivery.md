# 05 交付总结：范式双链 S1 后端骨架

- **task-id**：202607142230-paradigm-bilink-redesign
- **任务级别**：P
- **阶段状态**：S1 实现与验证已完成；Git 分批提交因 worktree 元数据为只读而未闭环；S2–S6 未开始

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

S1 后端骨架的功能与质量门已完成，无未解决设计疑义。但完整交付尚有一个环境阻塞：当前 worktree 的实际 Git 目录在 workspace 外的只读 sandbox 路径，首批 `git add/commit` 因无法创建 `index.lock` 而失败。未进行 push，也未用临时仓库伪造提交；需在可写 Git 元数据的环境中按文件组分批 commit 后才能标记完全闭环。
