# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `pwd && rg -n "复现级概念词汇|lexicon|Lexicon|category|usage|Reconstruction|AutoMigrate|analysis_version|analysisVersion" docs/adr pkg internal web tests -S` | 初始广搜 ADR、术语册与字段相关位置 | 成功；输出较大，包含构建产物噪声 |
| 2 | `rg --files agentic/tasks/202603100322-_template docs/engineering tests web/app pkg internal \| sed -n '1,240p'` | 查看模板与相关目录文件 | 成功 |
| 3 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功；输出 `202606112211` |
| 4 | `sed -n '1,140p' docs/adr/0020-artifact-pipeline-and-lexicon.md` 等精读命令 | 阅读 ADR、模型、lexicon 核心代码、前端页面 | 成功 |
| 5 | `rg -n "LexiconTerm|lexicon|AutoMigrate|ExportMarkdown|ExportCSV|UpsertTerms|ListAllTerms|ListTerms\\(" internal pkg web/app/src/lib/api.ts -S` 等精读命令 | 定位 API、AutoMigrate、测试和 handler | 成功 |
| 6 | `sed -n '1,160p' agentic/tasks/202603100322-_template/01-requirements.md ... commands.md` | 读取任务模板 | 失败；模板目录无 `commands.md` |
| 7 | `mkdir -p agentic/tasks/202606112211-m2-lexicon-redefinition` | 创建本任务目录 | 成功 |
| 8 | `apply_patch` | 新建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`commands.md` | 成功 |
| 9 | `apply_patch` | 扩展模型、类型、normalizer 校验、store 替换写入、prompt、导出、API、前端和测试 | 成功 |
| 10 | `gofmt -w internal/models/lexicon_term.go pkg/lexicon/types.go pkg/lexicon/normalizer.go pkg/lexicon/store.go pkg/lexicon/export.go pkg/lexicon/extractor.go pkg/lexicon/engine_test.go pkg/lexicon/export_test.go pkg/api/artifact/dto.go pkg/api/artifact/service.go pkg/api/artifact/service_m2_test.go` | 格式化 Go 文件 | 成功 |
| 11 | `rg -n "category|usage|Reconstruction Prompt|复现级概念词汇|invalid_category|missing_usage" internal/models pkg/lexicon pkg/api/artifact web/app/src -S` | 检查新字段与 prompt/导出覆盖 | 成功 |
| 12 | `GOCACHE=/tmp/go-build-cache go test ./pkg/lexicon ./pkg/api/artifact` | 后端聚焦测试 | 通过 |
| 13 | `GOCACHE=/tmp/go-build-cache go build ./...` | 后端全量构建 | 通过 |
| 14 | `GOCACHE=/tmp/go-build-cache go test ./...` | 后端全量测试 | 通过 |
| 15 | `test -d node_modules && echo node_modules-present || echo node_modules-missing` | 检查前端依赖是否存在 | 成功；`node_modules-present` |
| 16 | `test -f package-lock.json && echo package-lock-present || echo package-lock-missing && sed -n '1,120p' package.json` | 检查前端 lockfile 与脚本 | 成功 |
| 17 | `npx tsc --noEmit` | 前端 TypeScript 检查 | 通过 |
| 18 | `npm run build` | 前端生产构建 | 通过；仅有既有 ESLint warnings |
| 19 | `apply_patch` | 新建 `04-verification.md`、`05-delivery.md` 并更新命令记录 | 成功 |
| 20 | `sed -n '1,220p' /tmp/m2-redef-report.md ...` 与 `nl -ba ...` | 最终自查报告、交付文档和关键实现位置 | 成功 |
