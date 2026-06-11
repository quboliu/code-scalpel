# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 获取 task-id 时间前缀 | 成功，输出 `202606110954` |
| 2 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print` | 查看任务文档模板 | 成功 |
| 3 | `sed -n '1,220p' docs/adr/0019-unified-asset-core.md` | 阅读 ADR 0019 目标语义和迁移步骤 | 成功 |
| 4 | `rg -n "DocumentTemplate|DiagramTemplate|published_version_id|default_version_id|visibility|Publish|Unpublish|public|private" internal/bootstrap/assetcore internal/models pkg/api/diagramparadigm pkg/api/doccreation pkg/api/market` | 全局定位范式发布/读取相关实现 | 成功，输出较长并被截断 |
| 5 | `sed -n '1,220p' agentic/tasks/202603100322-_template/01-requirements.md` | 查看需求模板格式 | 成功 |
| 6 | `sed -n '1,260p' internal/bootstrap/assetcore/step04_diagramset_visibility.go` | 参照 step04 迁移写法 | 成功 |
| 7 | `sed -n '1,260p' internal/bootstrap/assetcore/step04_diagramset_visibility_test.go` | 参照 step04 sqlite 测试写法 | 成功 |
| 8 | `sed -n '1,220p' internal/bootstrap/assetcore/steps.go` | 尝试定位 assetcore registry | 失败，文件不存在 |
| 9 | `rg --files internal/bootstrap/assetcore` | 定位 assetcore 文件 | 成功 |
| 10 | `sed -n '1,220p' internal/bootstrap/assetcore/*.go` | 查看 assetcore helper 与测试基础设施 | 成功 |
| 11 | `sed -n '1,220p' internal/models/doc_creation.go` | 查看 DocumentTemplate 模型 | 成功 |
| 12 | `sed -n '1,220p' internal/models/diagram_template.go` | 查看 DiagramTemplate 模型 | 成功 |
| 13 | `sed -n '1,220p' internal/bootstrap/assetcore/registry.go` | 查看 step 注册机制 | 成功 |
| 14 | `rg -n "SetVisibility|Visibility|Publish|Unpublish|default_version_id|DefaultVersionID|Find|Get|ForkParadigm|DocumentTemplate|DiagramTemplate" pkg/api/diagramparadigm pkg/api/doccreation pkg/api/market -g '*.go'` | 定位服务层读写路径 | 成功，输出较长并被截断 |
| 15 | `sed -n '1,280p' pkg/api/diagramparadigm/service.go` | 查看图范式服务前半段 | 成功 |
| 16 | `sed -n '1,240p' pkg/api/diagramparadigm/dto.go` | 查看图范式 DTO | 成功 |
| 17 | `sed -n '240,620p' pkg/api/diagramparadigm/service.go` | 查看图范式服务后半段 | 成功 |
| 18 | `sed -n '1,380p' pkg/api/diagramparadigm/binding_service.go` | 查看图范式绑定消费路径 | 成功 |
| 19 | `sed -n '1,220p' pkg/api/doccreation/paradigm_service.go` | 尝试定位写作范式服务文件 | 失败，文件不存在 |
| 20 | `sed -n '1740,1820p' pkg/api/doccreation/service.go && sed -n '2550,2605p' pkg/api/doccreation/service.go && sed -n '3520,3585p' pkg/api/doccreation/service.go` | 查看写作范式引用验证路径 | 成功 |
| 21 | `rg --files pkg/api/doccreation` | 定位 doccreation 文件 | 成功 |
| 22 | `rg -n "CreateParadigm|GetParadigm|DefaultVersionID|visibility|Visibility|SetDefault|DocumentTemplate" pkg/api/doccreation -g '*.go'` | 定位写作范式服务路径 | 成功 |
| 23 | `sed -n '1,240p' pkg/api/doccreation/paradigm.go` | 查看写作范式服务前半段 | 成功 |
| 24 | `sed -n '240,520p' pkg/api/doccreation/paradigm.go` | 查看写作范式服务后半段 | 成功 |
| 25 | `rg -n "Update\\(\\\"visibility\\\"|Updates\\(.*visibility|Visibility.*Public|Visibility.*Private|visibility.*public|visibility.*private|Set.*Visibility|Publish|Unpublish|publish|unpublish" pkg/api/diagramparadigm pkg/api/doccreation pkg/api/market internal/models -g '*.go'` | 查找 publish/unpublish 或 visibility 直接写路径 | 成功 |
| 26 | `sed -n '820,960p' pkg/api/doccreation/handler.go` | 查看写作范式 handler | 成功 |
| 27 | `sed -n '60,130p' pkg/api/diagramparadigm/handler.go && sed -n '130,220p' pkg/api/diagramparadigm/handler.go` | 查看图范式 handler | 成功 |
| 28 | `sed -n '1,120p' pkg/api/doccreation/dto.go && sed -n '450,575p' pkg/api/doccreation/dto.go && sed -n '1040,1085p' pkg/api/doccreation/dto.go` | 查看写作范式 DTO | 成功 |
| 29 | `sed -n '1,70p' pkg/api/diagramparadigm/handler.go` | 查看图范式路由注册 | 成功 |
| 30 | `sed -n '220,360p' pkg/api/diagramparadigm/handler.go` | 查看图范式错误映射 | 成功 |
| 31 | `sed -n '70,95p' pkg/api/doccreation/handler.go && sed -n '940,990p' pkg/api/doccreation/handler.go` | 查看写作范式路由与归档 handler | 成功 |
| 32 | `sed -n '1,430p' pkg/api/market/service.go` | 查看 Market 图范式公开读取 | 成功 |
| 33 | `sed -n '1,220p' pkg/api/diagramparadigm/service_test.go` | 查看图范式测试 DB 与 helper | 成功 |
| 34 | `sed -n '220,760p' pkg/api/diagramparadigm/service_test.go` | 查看图范式 public/fork 测试 | 成功 |
| 35 | `sed -n '1,220p' pkg/api/doccreation/paradigm_service_test.go` | 查看写作范式测试 | 成功 |
| 36 | `sed -n '1,130p' pkg/api/market/service_test.go` | 查看 Market 测试 DB | 成功 |
| 37 | `rg -n "CREATE TABLE document_templates|CREATE TABLE diagram_templates|document_templates \\(|diagram_templates \\(" pkg/api/doccreation pkg/api/diagramparadigm pkg/api/market -g '*_test.go'` | 定位手写模板表 DDL/seed | 成功 |
| 38 | `sed -n '1840,1910p' pkg/api/doccreation/service_test.go` | 查看 doccreation 测试 DB template schema | 成功 |
| 39 | `sed -n '120,260p' pkg/api/market/service_test.go` | 查看 Market seed helper | 成功 |
| 40 | `sed -n '1,120p' pkg/api/doccreation/references_test.go && sed -n '130,180p' pkg/api/doccreation/references_test.go` | 查看 doccreation references 测试 schema | 成功 |
| 41 | `rg -n "LoadParadigmVersionBody|LoadBoundParadigmBody" -g '*.go'` | 定位图范式注入调用方 | 成功 |
| 42 | `sed -n '1,120p' pkg/api/access/*.go` | 查看 access helper 语义 | 成功 |
| 43 | `sed -n '70,130p' pkg/api/drawchat/service.go` | 查看 drawchat 图范式 body 加载方式 | 成功 |
| 44 | `sed -n '1,150p' pkg/api/doccreation/references.go && sed -n '1200,1275p' pkg/api/doccreation/service.go && sed -n '1385,1475p' pkg/api/doccreation/service.go` | 查看写作范式引用/计划消费路径 | 成功 |
| 45 | `rg -n "DocumentTemplate|document_templates|default_version_id|writing_paradigm|DocumentTemplateVersionID" pkg/composerctx -g '*.go'` | 定位共享 @ 引用 resolver | 成功 |
| 46 | `sed -n '1,70p' pkg/api/doccreation/service.go && sed -n '1160,1195p' pkg/api/doccreation/handler.go` | 查看 doccreation error 定义和错误映射 | 成功 |
| 47 | `sed -n '200,330p' pkg/composerctx/resolver.go` | 查看 composerctx 写作范式 resolver | 成功 |
| 48 | `sed -n '330,430p' pkg/composerctx/resolver.go` | 查看 composerctx 图范式 resolver | 成功 |
| 49 | `sed -n '1,360p' pkg/api/diagramparadigm/binding_service_test.go` | 查看图范式绑定测试 | 成功 |
| 50 | `sed -n '1380,1430p' pkg/api/doccreation/service_test.go` | 查看 doccreation public template seed | 成功 |
| 51 | `sed -n '1884,1904p' pkg/api/doccreation/service_test.go` | 查看 doccreation template schema 片段 | 成功 |
| 52 | `sed -n '136,170p' pkg/api/doccreation/references_test.go` | 查看 references 测试 template schema/insert | 成功 |
| 53 | `nl -ba pkg/api/doccreation/service_test.go | sed -n '1400,1410p;1890,1902p' && nl -ba pkg/api/doccreation/references_test.go | sed -n '138,166p'` | 用行号确认补丁上下文 | 成功 |
| 54 | `rg -n "document_templates \\(.*default_version_id, status|diagram_templates \\(.*default_version_id, status|CREATE TABLE document_templates .*default_version_id text, status|CREATE TABLE diagram_templates .*default_version_id text, status|visibility text, owner_id text, default_version_id text, status" pkg internal -g '*_test.go'` | 检查旧 DDL/insert 残留 | 成功，剩余项在非本次验证包的 doccollection 测试 |
| 55 | `rg -n "DiagramTemplateVisibilityPublic|DocumentTemplateVisibilityPublic" pkg/api/diagramparadigm pkg/api/doccreation pkg/api/market pkg/composerctx -g '*_test.go'` | 检查 public seed 是否带发布指针 | 成功 |
| 56 | `rg -n "published_version_id" pkg/api/diagramparadigm pkg/api/doccreation pkg/api/market pkg/composerctx internal/models internal/bootstrap/assetcore -g '*.go'` | 检查新字段覆盖面 | 成功 |
| 57 | `gofmt -w ...` | 格式化本次修改的 Go 文件 | 成功 |
| 58 | `rg -n "default_version_id text, status|default_version_id, status|Scopes\\(access.VisibleScope\\(\\\"t\\\", userID, models.DocumentTemplateVisibilityPublic\\)\\)|Scopes\\(access.VisibleScope\\(\\\"t\\\", userID, models.DiagramTemplateVisibilityPublic\\)\\)|Update\\(\\\"visibility\\\", models\\.(DocumentTemplate|DiagramTemplate)VisibilityPublic" internal pkg -g '*.go'` | 静态检查旧公开读取/DDL 残留 | 成功，剩余项在非本次足迹 doccollection 测试 |
| 59 | `go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramparadigm/... ./pkg/api/doccreation/... ./pkg/api/market/...` | 按用户指定测试命令验证 | 失败，Go 默认 cache 位于只读 `/home/quboliu/.cache/go-build` |
| 60 | `GOCACHE=/tmp/go-build go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramparadigm/... ./pkg/api/doccreation/... ./pkg/api/market/...` | 使用可写 cache 复跑指定测试 | 成功 |
| 61 | `GOCACHE=/tmp/go-build go build ./...` | 全仓构建验证 | 成功 |
| 62 | `GOCACHE=/tmp/go-build go build ./... && GOCACHE=/tmp/go-build go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramparadigm/... ./pkg/api/doccreation/... ./pkg/api/market/...` | 串联执行构建与指定包测试 | 成功 |
| 63 | `GOCACHE=/tmp/go-build go test ./pkg/composerctx/...` | 额外验证共享 @ 引用 resolver | 成功 |
| 64 | `rg -l "PublishedVersionID|published_version_id|PublishParadigm|UnpublishParadigm|publishedTemplateVersion|publishedParadigmVersion|publishedDocumentTemplateVersion|publishedDiagramTemplateVersion|template-published-version|TemplatePublishedVersion" internal/bootstrap/assetcore internal/models pkg/api/diagramparadigm pkg/api/doccreation pkg/api/market pkg/composerctx` | 汇总相关文件清单 | 成功 |
| 65 | `rg -n "func \\(s \\*Service\\) (ListParadigms|GetParadigm|ForkParadigm|SetDiagramParadigmBinding|UpgradeDiagramParadigmBinding|LoadBoundParadigmBody|LoadParadigmVersionBody|ListTemplates|findTemplateVersionWithDB)|func \\(r \\*Resolver\\) lookup(Writing|Diagram)Paradigm|func \\(s \\*Service\\) listPublicDiagramParadigms" pkg/api/diagramparadigm pkg/api/doccreation pkg/api/market pkg/composerctx` | 汇总消费侧改动点 | 成功 |
| 66 | `rg -n "func Test(PublishThenDraftEditDoesNotChangePublic|Publish.*WithoutVersionFails|TemplatePublishedVersion)" internal/bootstrap/assetcore pkg/api/diagramparadigm pkg/api/doccreation` | 汇总新增关键测试 | 成功 |
| 67 | `test -s /tmp/m1-s4-report.md && sed -n '1,220p' /tmp/m1-s4-report.md` | 确认完整报告已写入 | 成功 |
| 68 | `rg -n "t\\.Skip|Skip\\(" internal/bootstrap/assetcore pkg/api/diagramparadigm pkg/api/doccreation pkg/api/market` | 检查目标包是否存在 skip 测试 | 无匹配，命令退出码 1 |
