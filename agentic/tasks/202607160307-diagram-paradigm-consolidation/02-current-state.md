# 02 现状分析（后端）：旧图范式引用面清单（运行产物 + 源码穷举）

- **task-id**：202607160307-diagram-paradigm-consolidation

## 一、运行产物取证（2026-07-16 直查 codescalpel-postgres）

| 指标 | 值 |
| --- | --- |
| diagram_templates / diagram_template_versions | **0 / 0 行** |
| diagram_sets 总数 / bound_diagram_template_version_id 非空 | 403 / **0** |
| Market 可上架（public+published+active） | **0** |
| 统一范式 paradigms(target_kind=diagram) / links(asset_kind=diagram) | **407 / 407** |
| （第三批参考）document_templates / documents 绑定 | 2 / 0 |
| seed 写 diagram_templates | 零（bootstrap/cmd grep 零命中，仅 seed_engine_skills.go:23 TODO 注释） |

结论：旧系统零使用，「汲取内容」对象为零；收编 = 纯删除 + 消费路径切换。

## 二、包与路由

- 整包删：`pkg/api/diagramparadigm/`（9 文件，handler/service/repository/repository_gorm/binding_service/distill/dto + 2 测试）。
- 路由：handler.go:25-38 `/diagram-paradigms` 11 条 + :43-48 `/diagrams/:id/paradigm*` 3 条。
- router.go 注入点：:20 import、:227 字段、:400 构造、:438 WithLLM、**:497 `drawChatService.WithParadigmService`（唯一服务级消费者）**、:535/:550-551 注册。
- 包导入者全集：router.go、drawchat/service.go:14、drawchat/paradigm_inject_test.go:21。
- **authz 路由门禁**：`pkg/api/testdata/authz_routes.tsv:64-74,81-83` 共 14 行，authz_route_gate_test.go:40 消费——删路由必须同步删行，否则 gate 红。

## 三、drawchat 双链现状（核心）

- **旧链（删）**：dto.go:33-39 `paradigm_version_id` 字段；service.go:62-64/:133-139/:146-190（loadParadigmBody，`LoadBoundParadigmBody` 唯一生产调用点 :180）；注入在 service_unified.go:85-88（且排在统一范式之前）。
- **新链（已就绪）**：service.go:101 `WithDB` 自动挂 `paradigmreference.NewResolver(db)`；:113-131 `PrepareParadigmReferences`（handler.go:58 SSE 前调用）；注入 service_unified.go:90-92 + references.resolved 事件。generation/doccreation 同构。
- Resolver 已支持按 diagram 合参：resolver.go:162-174 Kind=asset → :215-226 JOIN paradigm_asset_links → :235-236 owner 校验；diagram 创建/更新已入队抽取（diagramset/service.go:755-756）。
- **与 generation/doccreation 的唯一差异 = drawchat 还挂着旧链**。

## 四、models / 迁移 / 表

- 模型删：internal/models/diagram_template.go；DiagramSet 4 绑定列（diagram_set.go:111-125，:116/:125 带 json tag 会出现在响应里）。
- 4 列读写点全集仅在 binding_service.go（包外零读写）。
- AutoMigrate：internal/migrate/registry.go:201-203。
- **fresh DB 重放风险**：历史迁移 0116（migrate_visibility_collapse.go:25）与 0122 assetcore step02/05/06/07 的 raw SQL 直指 diagram_templates——摘模型后 fresh DB "relation does not exist"。须同步编辑历史迁移 + 删 0108/0109（migrate_diagram_paradigm_binding.go / _reference.go，registry.go:48-49）+ 新增 drop 迁移（先例：0121 drop_template_tables.go:19；ledger 机制 runner.go:56-72）。

## 五、Market / assets / worker

- pkg/assets/descriptor.go:11,92-95（KindDiagramParadigm + View/Fork/Borrow/Reference）。
- pkg/api/market：dto.go:3,23-25,90,106；handler.go:34,36,44,86-87；repository.go:33；repository_gorm.go:108-127（ListPublicDiagramParadigms）；service.go:185-196,278,328-341；service_test.go:447-543。
- **worker artifact 管线（包外最大活消费者，易漏）**：cmd/worker/main.go:691-884（LoadDiagramParadigm :710-723、raw SQL :818-821、wiring :972/:994/:998）；pkg/artifact/prompt.go:81-107（meta 键 :83-88 含 diagram_template_version_id/_id，:94-95 无 ref 回退内置默认）；types.go:232-234；handlers.go:410/:431/:647/:663。注意 `paradigm_version_id`/`paradigm_id` 通用键与写作范式分支共享，勿连坐。
- composer @图范式：pkg/composerctx/resolver.go:118-120,321-411、types.go:10、pkg/agent/references.go:26、drawchat/dto.go:122。

## 六、测试处置清单

- 删：diagramparadigm/*_test.go、drawchat/paradigm_inject_test.go。
- 改：market/service_test.go:447-543；composerctx/resolver_test.go:117-135,195-196、projection_test.go:56；drawtools/save_diagram_test.go:142-143；diagramset/service_test.go:893（DDL）；doccreation/service_fixtures_test.go:199（DDL）、references_test.go:42；bootstrap/seed_test_helpers_test.go:160（DDL）；assetcore step05/06/07 测试；artifact/orchestrator_test.go:866,876,1028-1053。
- 保留勿动：drawchat/paradigm_references_s4a_test.go、generation/service_paradigm_references_test.go、doccreation/paradigm_references_test.go 与 paradigm_service_test.go（写作范式）、pkg/api/paradigm/*、diagramset/paradigm_extraction_hooks_test.go。

## 七、OpenAPI 与命名撞车红线

- 后端 api/openapi.yaml **无** /diagram-paradigms 条目（漂移门禁单向 spec→路由 + 覆盖底线 21，不受影响）；前端 gen 类型来源是前端仓 openapi/openapi.yaml，须前端侧删除后重生成。
- 勿误删（命名撞车）：drawtools `retrieve_diagram_template`（检索的是 DiagramSet）、doccreation `{{diagram_template_count}}` 占位符（DiagramSet 引用数，DB 活契约）、BoundParadigmDocument*（写作范式）、DocumentTemplate 全部、CONTEXT.md/ADR 0014 文档条目（标注 superseded 即可）。
