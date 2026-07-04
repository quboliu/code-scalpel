# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' /home/quboliu/.agents/skills/diagnose/SKILL.md` | 读取 diagnose 技能说明 | 成功 |
| 2 | `git status --short --branch` | 检查后端工作区状态 | 成功，只有 `.codex-scratch/` 未跟踪 |
| 3 | `rg -n "ListSymbolCandidates|CountProjectNodes|readPackageTopology|readPackageDependencies|defaultNormalizationBucketTimeout|bucket" pkg/lexicon` | 定位 lexicon 候选和归一化实现 | 成功 |
| 4 | `sed -n ... pkg/lexicon/*.go` | 阅读 lexicon graph reader、extractor、boundary、normalizer、engine | 成功 |
| 5 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功 |
| 6 | `gofmt -w pkg/lexicon/neo4j.go pkg/lexicon/normalizer.go pkg/lexicon/engine.go pkg/lexicon/engine_test.go` | 格式化 lexicon 改动 | 成功 |
| 7 | `go test ./pkg/lexicon` | 跑 lexicon 针对性测试 | 成功 |
| 8 | `go test ./pkg/lexicon ./pkg/artifact` | 跑 lexicon 与 artifact 相关测试 | 成功 |
| 9 | `go test ./...` | 跑后端全量 Go 测试 | 成功 |
