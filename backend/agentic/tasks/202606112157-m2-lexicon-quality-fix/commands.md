# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/diagnose/SKILL.md` | 读取 diagnose 技能流程 | 成功 |
| 2 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606112157` |
| 3 | `rg -n "lexicon|scope_ref|scopeRef|domain|evidence|README|readme|candidate|go.mod|module" pkg internal cmd tests -g '*.go'` | 定位术语册相关代码 | 成功 |
| 4 | `rg --files pkg internal cmd tests agentic/tasks/202603100322-_template docs/engineering | rg 'lexicon|template|testing|debugging|go$|md$'` | 查找相关文件和模板 | 成功 |
| 5 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print` | 查看任务模板文件 | 成功 |
| 6 | `sed -n '1,260p' pkg/lexicon/types.go` | 阅读 lexicon 类型定义 | 成功 |
| 7 | `sed -n '1,320p' pkg/lexicon/extractor.go` | 阅读候选抽取实现 | 成功 |
| 8 | `sed -n '1,320p' pkg/lexicon/normalizer.go` | 阅读归一实现 | 成功 |
| 9 | `sed -n '1,320p' pkg/lexicon/store.go` | 阅读落库实现 | 成功 |
| 10 | `sed -n '1,360p' pkg/lexicon/neo4j.go` | 阅读图谱候选读取实现 | 成功 |
| 11 | `sed -n '1,320p' pkg/lexicon/engine.go` | 阅读 build 编排 | 成功 |
| 12 | `sed -n '1,260p' pkg/lexicon/engine_test.go` | 阅读已有 lexicon 测试 | 成功 |
| 13 | `sed -n '1,320p' pkg/lexicon/export_test.go` | 阅读导出测试 | 成功 |
| 14 | `sed -n '260,520p' pkg/lexicon/normalizer.go` | 阅读 bucket/alias helper | 成功 |
| 15 | `sed -n '1,220p' pkg/lexicon/prompts/normalize_terms.md` | 阅读术语归一 prompt | 成功 |
| 16 | `rg -n "qualified_name|Properties|module|go.mod|file" pkg/analyzer/golang pkg/graph/neo4j -g '*.go'` | 取证图谱节点属性来源 | 成功 |
| 17 | `sed -n '1,180p' docs/engineering/testing.md` | 读取测试纪律 | 成功 |
| 18 | `sed -n '1,140p' pkg/analyzer/golang/ir_converter.go` | 阅读 Go IR package/file 节点生成 | 成功 |
| 19 | `sed -n '140,380p' pkg/analyzer/golang/ir_converter.go` | 阅读 Go IR imports 节点生成 | 成功 |
| 20 | `sed -n '680,730p' pkg/graph/neo4j/writer.go` | 阅读 external stub 生成 | 成功 |
| 21 | `rg -n "external|PkgPath|PackageInfo|Import|isStd|Standard|Dependency|go list|packages" pkg/analyzer/golang -g '*.go'` | 搜索依赖/stdlib 标识 | 成功 |
| 22 | `rg -n "BuildResult|Lexicon.*Build|lexicon.*Build|TermCount|BucketCount|CandidateCount|ArtifactMeta|lexicon_term_count|Dropped" pkg internal cmd -g '*.go'` | 查找 build result 和 meta 使用点 | 成功 |
| 23 | `sed -n '1,260p' pkg/artifact/processor.go` | 阅读 artifact run meta 写入 | 成功 |
| 24 | `sed -n '1,220p' pkg/artifact/orchestrator.go` | 阅读 artifact run 创建 | 成功 |
| 25 | `sed -n '1,120p' internal/models/artifact_run.go` | 阅读 ArtifactRun meta 字段 | 成功 |
| 26 | `sed -n '1,260p' pkg/artifact/handlers.go` | 阅读 LexiconHandler meta 生成 | 成功 |
| 27 | `sed -n '280,340p' cmd/worker/main.go` | 阅读 worker lexicon adapter | 成功 |
| 28 | `sed -n '180,260p' pkg/artifact/types.go` | 阅读 artifact LexiconBuildResult | 成功 |
| 29 | `sed -n '1,120p' go.mod` | 确认当前项目 module path | 成功 |
| 30 | `apply_patch` | 创建任务文档与命令记录 | 成功 |
| 31 | `apply_patch` | 新增 lexicon 边界 helper，接入 extractor/neo4j/engine | 成功 |
| 32 | `apply_patch` | 修改 normalizer/store/prompt，增加 evidence 锚点校验和落库兜底 | 成功 |
| 33 | `apply_patch` | 透传 lexicon 质量统计到 artifact meta 和 worker adapter | 成功 |
| 34 | `sed -n '260,360p' pkg/lexicon/engine_test.go` | 查看测试文件尾部 fake provider 与现有测试 | 成功 |
| 35 | `apply_patch` | 新增并更新 lexicon 单测 | 第一次补丁上下文不匹配，未改文件 |
| 36 | `sed -n '130,240p' pkg/lexicon/engine_test.go` | 重新查看实际测试上下文 | 成功 |
| 37 | `sed -n '300,350p' pkg/lexicon/engine_test.go` | 查看截断拆桶测试上下文 | 成功 |
| 38 | `apply_patch` | 按实际上下文新增 stdlib/path/store/normalizer 测试 | 成功 |
| 39 | `apply_patch` | 更新截断拆桶测试 evidence fixture | 成功 |
| 40 | `gofmt -w pkg/lexicon/boundary.go pkg/lexicon/types.go pkg/lexicon/extractor.go pkg/lexicon/neo4j.go pkg/lexicon/engine.go pkg/lexicon/normalizer.go pkg/lexicon/store.go pkg/lexicon/engine_test.go pkg/artifact/types.go pkg/artifact/handlers.go cmd/worker/main.go` | 格式化 Go 文件 | 成功 |
| 41 | `rg -n "Normalize\\(" pkg cmd internal tests -g '*.go'` | 检查 Normalizer 签名调用点 | 成功 |
| 42 | `GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon/...` | 跑 lexicon 定向测试 | 失败：截断拆桶 fake 响应与排序后二分 bucket 不匹配，导致 2 条被新锚点校验拒收 |
| 43 | `apply_patch` | 修正截断拆桶测试 fake 响应顺序 | 成功 |
| 44 | `gofmt -w pkg/lexicon/engine_test.go` | 格式化测试文件 | 成功 |
| 45 | `GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon/...` | 重跑 lexicon 定向测试 | 成功 |
| 46 | `GOCACHE=/tmp/code-scalpel-go-cache go build ./...` | 全量构建验证 | 成功 |
| 47 | `GOCACHE=/tmp/code-scalpel-go-cache go test ./...` | 全量测试验证 | 成功 |
| 48 | `apply_patch` | 补图谱候选反推 root module fallback 和 Store `scope_ref` 规范化 | 成功 |
| 49 | `gofmt -w pkg/lexicon/boundary.go pkg/lexicon/extractor.go pkg/lexicon/normalizer.go pkg/lexicon/store.go` | 格式化补丁涉及文件 | 成功 |
| 50 | `sed -n '1,30p' pkg/lexicon/normalizer.go` | 自查 normalizer imports | 成功，发现缺少 `path` import |
| 51 | `sed -n '1,24p' pkg/lexicon/store.go` | 自查 store imports | 成功，发现缺少 `path` import |
| 52 | `rg -n "path\\.Dir|import \\(" pkg/lexicon/normalizer.go pkg/lexicon/store.go pkg/lexicon/boundary.go` | 定位 `path.Dir` 使用点 | 成功 |
| 53 | `apply_patch` | 补 `path` import | 成功 |
| 54 | `gofmt -w pkg/lexicon/normalizer.go pkg/lexicon/store.go pkg/lexicon/boundary.go` | 重新格式化补丁涉及文件 | 成功 |
| 55 | `GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon/...` | 重跑 lexicon 定向测试 | 成功 |
| 56 | `GOCACHE=/tmp/code-scalpel-go-cache go build ./...` | 重新全量构建验证 | 成功 |
| 57 | `GOCACHE=/tmp/code-scalpel-go-cache go test ./...` | 重新全量测试验证 | 成功 |
| 58 | `apply_patch` | 更新验证/交付文档并写 `/tmp/m2-fix3-report.md` | 成功 |
| 59 | `test -f /tmp/m2-fix3-report.md && wc -l /tmp/m2-fix3-report.md` | 确认报告文件存在 | 成功，57 行 |
| 60 | `rg -n "t\\.Skip|Skip\\(" pkg/lexicon` | 检查 lexicon 测试是否使用 skip | 成功，无匹配（命令退出码 1 表示未找到匹配） |
| 61 | `sed -n '1,260p' /tmp/m2-fix3-report.md` | 检查报告内容 | 成功 |
| 62 | `apply_patch` | 补充最终命令记录 | 成功 |
