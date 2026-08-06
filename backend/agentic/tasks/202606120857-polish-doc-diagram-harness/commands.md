# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `pwd` | 确认当前 worktree | 成功 |
| 2 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，得到 `202606120857` |
| 3 | `rg --files docs/adr pkg/artifact agentic/tasks \| head -200` | 勘察 ADR、artifact 与任务目录文件 | 成功 |
| 4 | `sed -n '1,240p' docs/adr/0020-artifact-pipeline-and-lexicon.md` | 阅读 ADR 0020 | 成功 |
| 5 | `sed -n '1,260p' docs/adr/0016-unified-agent-harness.md` | 阅读 ADR 0016 | 成功 |
| 6 | `sed -n '1,220p' docs/adr/0011-document-template-as-writing-paradigm.md` | 阅读文档范式 ADR | 成功 |
| 7 | `sed -n '1,220p' docs/adr/0009-cody-global-agent-animation-architecture.md` | 按用户提示核对 ADR 0009 | 成功，确认模板范式实际在 ADR 0011 |
| 8 | `sed -n ... pkg/artifact/*.go` | 勘察 artifact 类型、编排器、处理器、Neo4j loader | 成功 |
| 9 | `rg -n ... pkg internal` | 搜索 readme/diagram 入口、模板/范式服务、Harness 相关接口 | 成功 |
| 10 | `sed -n ... pkg/graph/neo4j/...` | 勘察可复用图谱事实接口 | 成功 |
| 11 | `sed -n '500,560p' cmd/worker/main.go` | 勘察 worker handler 装配 | 成功 |
| 12 | `mkdir -p agentic/tasks/202606120857-polish-doc-diagram-harness` | 创建任务文档目录 | 成功 |
| 13 | `gofmt -w pkg/artifact/types.go pkg/artifact/prompt.go pkg/artifact/handlers.go pkg/artifact/neo4j.go pkg/artifact/orchestrator_test.go cmd/worker/main.go` | 格式化 Go 改动 | 成功 |
| 14 | `go test ./pkg/artifact/...` | 按要求运行 artifact 包测试 | 失败；默认 Go build cache 位于只读 `/home/quboliu/.cache/go-build` |
| 15 | `GOCACHE=/tmp/go-build-cache go test ./pkg/artifact/...` | 使用沙箱可写 cache 重跑 artifact 包测试 | 成功 |
| 16 | `gofmt -w pkg/artifact/prompt.go` | 修正 import 后格式化 | 成功 |
| 17 | `GOCACHE=/tmp/go-build-cache go test ./pkg/artifact/...` | 修正后重跑 artifact 包测试 | 成功 |
| 18 | `GOCACHE=/tmp/go-build-cache go build ./...` | 按要求运行全仓构建 | 成功 |
| 19 | `rg -n "ProjectEvidence\|ArtifactParadigm\|LoadProjectEvidence\|WithProjectEvidence\|artifactParadigmLoader\|buildReadmePrompt\|buildDiagramPrompt" pkg/artifact cmd/worker/main.go` | 汇总核心改动位置 | 成功 |
