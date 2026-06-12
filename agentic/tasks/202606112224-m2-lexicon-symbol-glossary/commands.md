# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务 id 时间前缀 | 成功，输出 `202606112224` |
| 2 | `rg -n "三-2|符号|Symbol|lexicon|Reconstruction|artifact_meta|entry_kind" docs/adr/0020-artifact-pipeline-and-lexicon.md pkg internal web app tests -S` | 初始定位 ADR 与术语册代码 | 失败，`app` 路径不存在；输出仍显示相关命中 |
| 3 | `rg --files | rg '(^|/)(lexicon|artifact|migration|schema|web|app|frontend|package|vite|tsconfig|go.mod|Makefile)'` | 定位相关文件 | 成功 |
| 4 | `sed -n '1,140p' docs/adr/0020-artifact-pipeline-and-lexicon.md` 等纯查看命令 | 阅读 ADR 与现有实现 | 成功 |
| 5 | `rg -n "修订|再修订|Symbol Glossary|符号册|entry_kind|两段|三层|Reconstruction" docs/adr/0020-artifact-pipeline-and-lexicon.md docs/adr CONTEXT.md -S` | 查找用户指定 ADR 修订段 | 成功；未找到 2026-06-12 符号册修订段 |
| 6 | `mkdir -p agentic/tasks/202606112224-m2-lexicon-symbol-glossary` | 创建任务文档目录 | 成功 |
| 7 | `gofmt -w ...` | 格式化 Go 改动文件 | 成功 |
| 8 | `GOCACHE=/tmp/codex-gocache go test ./pkg/lexicon` | 聚焦验证 lexicon 引擎、store、导出 | 成功 |
| 9 | `GOCACHE=/tmp/codex-gocache go test ./pkg/artifact` | 聚焦验证 artifact handler | 成功 |
| 10 | `GOCACHE=/tmp/codex-gocache go test ./pkg/api/artifact` | 聚焦验证 API 分流 | 成功 |
| 11 | `GOCACHE=/tmp/codex-gocache go build ./...` | 全量 Go 构建 | 成功 |
| 12 | `GOCACHE=/tmp/codex-gocache go test ./...` | 全量 Go 测试 | 成功 |
| 13 | `cd web/app && npx tsc --noEmit` | 前端 TypeScript 验证 | 成功 |
| 14 | `cd web/app && npm run build` | 前端生产构建 | 成功；存在既有 lint warning，构建通过 |
| 15 | `gofmt -w pkg/lexicon/extractor.go pkg/lexicon/neo4j.go` | 符号候选读取改为不加总量 LIMIT 后格式化 | 成功 |
| 16 | `GOCACHE=/tmp/codex-gocache go build ./...` | 最终全量 Go 构建复验 | 成功 |
| 17 | `GOCACHE=/tmp/codex-gocache go test ./...` | 最终全量 Go 测试复验 | 成功 |
| 18 | `cd web/app && npx tsc --noEmit` | 最终前端 TypeScript 复验 | 成功 |
| 19 | `cd web/app && npm run build` | 最终前端生产构建复验 | 成功；存在既有 lint warning，构建通过 |
