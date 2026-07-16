# commands.md — 202607160307-diagram-paradigm-consolidation（backend）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `docker exec codescalpel-postgres psql`（10 项 UNION 计数） | 运行产物取证：旧系统 0 模板/0 版本/0 绑定/0 上架；统一范式 407/407；document_templates 2/绑定 0 | 成功，定性「零迁移纯删除」 |
| 2 | Explore subagent（后端引用面） | 七项清单穷举；首轮 API stream idle timeout 中断，SendMessage 断点续跑成功 | 成功，结论入 02 |
| 3 | Read drawchat service/dto/service_unified、paradigmreference/resolver | 亲验注入链与 Resolve 错误语义（asset 非 owner 整体报错 / 无范式链为空结果） | 成功，决定自动合参走 ownership 预校验 best-effort |
| 4 | Edit drawchat：删旧注入链（loadParadigmBody/WithParadigmService/paradigm_version_id）+ PrepareParadigmReferences 增 implicitDiagramReference | 注入切统一范式 | 成功 |
| 5 | python 锚定切除 + Edit：composerctx @图范式链、market 五文件、assets descriptor、worker artifact loader 切统一表、prompt.go meta 键、models 4 列、migrate registry/0108/0109/0116/assetcore steps、authz tsv 14 行、router.go 六处、删 diagramparadigm 包 | 主删除面 | 成功；插曲：descriptor.go 首次脚本会误删 Skill 条目，checkout 恢复后改用 Edit 精确删除；composerctx 函数族首轮残留 3 个 helper，二轮补删 |
| 6 | `go build ./...` + `go vet ./...` 迭代 | 编译面收口 | 三轮修复测试 fallout（step06/step05/step07/descriptor/projection/resolver/save_diagram/market service_test 断言与 fixtures 按新契约更新，总数 12→9 等） |
| 7 | `go test`（composerctx/market/drawchat/artifact/assetcore/assets/drawtools/bootstrap） | 受影响包测试 | 全绿（step05 首轮红→按新契约更新后绿） |
| 8 | `make gate` | 后端全量门禁 | 见 04 |
