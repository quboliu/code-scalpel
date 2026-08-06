# 03 方案设计：旧图范式收编（零迁移纯删除 + drawchat 注入切统一范式）

- **task-id**：202607160307-diagram-paradigm-consolidation
- 用户裁决基线：汲取-融合-彻底丢弃，不做适配层不双轨长存。取证结论：可汲取内容为零 ⇒ 纯删除。

## 一、候选方案对比

| 方案 | 说明 | 结论 |
| --- | --- | --- |
| A 纯删除 + 注入切换（选定） | 旧系统整删；drawchat 范式注入只留统一链，并在带 `diagram_set_id` 的请求上自动合参该图已链的统一范式 | ✅ 零迁移（表空实证）、代码面收敛为单系统 |
| B 内容迁移后删除 | diagram_templates → paradigms 迁移脚本 | ✘ 无迁移对象（0 行），脚本是摆设 |
| C 适配层长存 | 旧 API 包一层转发统一系统 | ✘ 用户明令禁止 |

## 二、最终方案

### 2.1 drawchat 注入切换（对等性论证）

- 删旧链：`service_unified.go:85-88` 注入块、`service.go` loadParadigmBody/WithParadigmService/paradigmService 字段、`dto.go` `paradigm_version_id` 字段与 `diagram_paradigm` 枚举注释。
- **升级替代**：`PrepareParadigmReferences` 中，当 `req.DiagramSetID` 非空且显式 refs 未含该资产时，自动追加 `paradigmreference.Reference{Kind: asset, AssetKind: diagram, ID: req.DiagramSetID}`——生成时合参「这张图自己被抽取出的统一范式」（407/403 全覆盖，范式抽取自图本身 ⇒ engine 天然一致）。owner 校验由 Resolver 自带。
- 对等结论：旧「绑定版本注入」实际使用 0 次；新行为让每张图**无须任何手动绑定**即带章法生成，另有 composer 显式 `@范式` 可覆盖——只升不降。旧「引擎强匹配防漂移」按裁决随旧系统丢弃（统一哲学：指导性参照非门禁；自动合参源为图自身范式，引擎天然一致）。
- 契约变更：请求字段 `paradigm_version_id` 移除（前端 `drawAgent.ts:31` 同步删）；`diagram_set_id` 保留。

### 2.2 后端删除清单（S1）

1. `pkg/api/diagramparadigm/` 整包；router.go 六处注入点。
2. composer @图范式链：composerctx/resolver.go 4 函数与注册、types.go:10、agent/references.go:26。
3. Market：pkg/assets/descriptor.go 条目 + pkg/api/market 五文件相关分支 + service_test fixtures。
4. worker artifact 旧 loader：cmd/worker/main.go LoadDiagramParadigm 与 raw SQL/wiring；pkg/artifact/prompt.go 的 diagram_template_* meta 键与 loadDiagramParadigm、types.go 接口、handlers.go 四处（保留 paradigm_version_id/paradigm_id 通用键的写作范式分支）。
5. models：diagram_template.go 整删；DiagramSet 4 绑定列删除；AutoMigrate registry.go:201-203 摘除。
6. 迁移链治理（fresh DB 重放安全）：删 0108/0109 注册与文件；编辑 0116 与 0122 assetcore step02/05/06/07 摘除对 diagram_templates 的 raw SQL（ledger 已应用库不受影响，fresh DB 不再引用不存在的表）；**阶段 B** 新增 `01xx_drop_diagram_paradigm` 迁移（DROP 两表 + diagram_sets DROP 4 列，先例 0121）。
7. authz_routes.tsv 删 14 行；测试按 02 清单删/改。
8. 文档：CONTEXT.md 图范式条目改收编说明；ADR 0014 标 superseded。

### 2.3 前端删除清单（S2，细案见前端仓同名任务 02）

组件目录整删 + 三挂载点、domains/types/barrel、composer `diagram_paradigm` kind 全链、Market borrow 通道整链拆（MarketBorrowTarget 空 union 问题）、diagram-sets 列表页 Tabs 壳收敛单视图（范式入口只剩 ✦ 翻转开关）、i18n 六语言键、openapi.yaml 删 10 path + 8 schema 后 `npm run gen:api`、测试四文件更新、e2e/commercial-smoke 旧用例删除、孤儿 doc-collection/ParadigmWorkspace 顺手清。

### 2.4 实施切片与部署顺序（灰度）

- **S1 后端**：删除 + 注入切换 + 迁移治理（不含 DROP）→ `make gate` → 部署 → 观察点：drawchat 真实生成一次带 references.resolved、日志无 diagram_templates 查询错、market assets 200。表保留为孤表（回滚窗）。
- **S2 前端**：删除 + 收敛 + regen → `npm run gate`（composer 变更触发 ST smoke，真实栈已是新后端）→ 部署 → frontend-verify 走 /diagram-sets、/market、studio 生成路径。
- **S3 阶段 B（验证绿后）**：加 drop 迁移部署，DROP 两表 + 4 列；`\dt` 验证；全量 `npm run test:st` 验收。
- 每切片独立 commit，task-id 一致。

## 三、回滚

- 代码：各仓单 commit `git revert`。
- 表：S1/S2 期间表未动；S3 后回滚 = revert + AutoMigrate 重建空表（无数据回填需求）。`rollback.sql` 落盘 4 列 ADD COLUMN 语句备查。

## 四、验证方案

1. `make gate`（authz 门禁、OpenAPI 单向漂移、覆盖率棘轮）+ `npm run gate`（含 ST smoke）。
2. 全仓 grep `diagramparadigm|DiagramTemplate|diagram_template|diagram_paradigm|BoundParadigm|bound_diagram` 仅剩：历史任务文档、ADR/CONTEXT 收编说明、命名撞车保留项（drawtools 检索工具、`{{diagram_template_count}}` 占位符）。
3. 症状级：studio 真实画图生成一次（观察 references.resolved 事件带统一范式）；/diagram-sets、/market、/paradigms/diagram 页面 console error 0。
4. S3 后 psql 验证表/列不存在；ST 全量绿。
