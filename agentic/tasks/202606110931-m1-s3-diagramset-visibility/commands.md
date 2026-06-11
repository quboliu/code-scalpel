# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "published_version_no\\|PublishedVersionNo\\|source_kind\\|visibility\\|published_version_id\\|publicScopeWhere" internal/models/diagram_set*.go internal/bootstrap/assetcore pkg/api/diagramset pkg/api/market/service.go` | 盘点 DiagramSet 旧字段与可见性谓词调用点 | 成功，发现模型、diagramset、market 多处旧谓词 |
| 2 | `apply_patch` | 新增任务文档与初始 commands.md | 成功 |
| 3 | `apply_patch` | 新增 step04 迁移与测试，更新 DiagramSet 模型 | 成功 |
| 4 | `apply_patch` | 替换 diagramset / market 的公开与发布谓词 | 成功 |
| 5 | `apply_patch` | 修正测试 schema、fixture 与断言 | 成功 |
| 6 | `rg -n "PublishedVersionNo\\|published_version_no" internal/models/diagram_set*.go pkg/api/diagramset pkg/api/market/service.go pkg/api/market/service_test.go` | 检查允许范围内旧字段残留 | 成功，允许范围内零命中 |
| 7 | `rg -n "source_kind\\s*=|source_kind\\s*<>|SourceKind ==|SourceKind !=|DiagramSourceBuiltin" pkg/api/diagramset pkg/api/market/service.go` | 检查 source_kind 是否仍参与公开性谓词 | 成功，仅剩来源过滤与 builtin 只读/版本可读判定 |
| 8 | `rg -n "published_version_no\\|PublishedVersionNo" --glob '*.go'` | 检查全仓 Go 文件旧字段残留 | 失败：足迹边界外仍有旧 bootstrap / studio / 多个测试引用 |
| 9 | `gofmt -w internal/models/diagram_set.go internal/bootstrap/assetcore/step04_diagramset_visibility.go internal/bootstrap/assetcore/step04_diagramset_visibility_test.go pkg/api/diagramset/service.go pkg/api/diagramset/publish_service.go pkg/api/diagramset/versions_service.go pkg/api/diagramset/dto.go pkg/api/diagramset/service_test.go pkg/api/market/service.go pkg/api/market/service_test.go` | 格式化本切片改动文件 | 成功 |
| 10 | `rg -n "published_version_no\\|PublishedVersionNo" internal/models/diagram_set*.go internal/bootstrap/assetcore/step04*.go pkg/api/diagramset pkg/api/market/service.go pkg/api/market/service_test.go` | 复查允许范围内旧字段残留 | 成功，零命中 |
| 11 | `rg -n "source_kind\\s*=\\|source_kind\\s*<>\\|SourceKind ==\\|SourceKind !=\\|DiagramSourceBuiltin" pkg/api/diagramset pkg/api/market/service.go` | 复查 source_kind 使用点 | 成功，剩余点为来源过滤、builtin 只读、builtin 版本读取 |
| 12 | `go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramset/... ./pkg/api/market/...` | 执行指定三包测试 | 失败：默认 `~/.cache/go-build` 在沙箱内只读 |
| 13 | `GOCACHE=/tmp/code-scalpel-gocache go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramset/... ./pkg/api/market/...` | 使用可写缓存重跑指定三包测试 | 成功，三包 ok |
| 14 | `GOCACHE=/tmp/code-scalpel-gocache go build ./...` | 执行用户指定全量构建 | 失败：足迹边界外 `internal/bootstrap/migrate_markdown_templates.go` 仍引用已删除的 `DocumentCollection.Visibility`；`pkg/api/studio/service.go` 仍引用已删除的 `DiagramSet.PublishedVersionNo` |
| 15 | `grep -rn "published_version_no\\|PublishedVersionNo" --include='*.go' .` | 执行用户指定全仓旧字段 grep | 失败：足迹边界外仍有旧 bootstrap、studio、drawtools、doccreation、drawchat、diagramparadigm 测试引用 |
| 16 | `rg -n "source_kind.*published\\|published.*source_kind\\|source_kind.*visibility\\|visibility.*source_kind\\|source_kind.*public\\|public.*source_kind" pkg/api/diagramset pkg/api/market/service.go` | 精确检查 diagramset/market 是否残留 source_kind 公开性复合谓词 | 成功，零命中 |
| 17 | `GOCACHE=/tmp/code-scalpel-gocache go build ./...` | 复跑全量构建确认阻塞稳定 | 失败，仍为边界外 document/studio 编译错误 |
| 18 | `apply_patch` | 更新验证/交付文档并写入 `/tmp/m1-s3-report.md` | 成功 |
| 19 | `test -s /tmp/m1-s3-report.md && wc -l /tmp/m1-s3-report.md` | 确认外部报告已生成且非空 | 成功，61 行 |
| 20 | `find agentic/tasks/202606110931-m1-s3-diagramset-visibility -maxdepth 1 -type f -print | sort` | 确认任务文档齐全 | 成功，6 份文档齐全 |
| 21 | `rg -n "待实施后补充\\|待完成\\|TODO" agentic/tasks/202606110931-m1-s3-diagramset-visibility /tmp/m1-s3-report.md` | 检查交付文档和报告无占位残留 | 成功，零命中 |
