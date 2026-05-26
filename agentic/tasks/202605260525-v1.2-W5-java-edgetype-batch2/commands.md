# commands.md — W5 Java EdgeType batch 2

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | task-id 时间戳 | 202605260525 |
| 2 | `git log --oneline -5 && git status -s` | 确认 main HEAD 4f5b7a5 + 干净 | OK |
| 3 | `grep -nE "EdgeType_..." proto/ir/v1/analysis.pb.go` | 验 W5 全部 9 EdgeType IR 常量已存在 | 全部存在（CALLS=3, RETURNS=9, ACCEPTS=10, READS=11, WRITES=12, FIELD_OF_TYPE=19, CONSTRAINS=20, TYPE_PARAM_OF=21, CAPTURES=24, TYPE_ASSERTS=27, CONVERTS_TO=30, PANICS_WITH=32） |
| 4 | `grep NodeType_NODE_TYPE_TYPE_PARAM proto/ir/v1/analysis.pb.go` | 验 TYPE_PARAM NodeType IR 常量 | NodeType=18 存在 |
| 5 | `grep ... ADR-0003 ...` | 确认 Java 列 W5 项均 ❌（升级目标） | 确认 |
| 6 | (codex spark) | W5 实施 track A | 待跑 |
| 7 | (codex gpt55h) | W5 实施 track B | 待跑 |
| 8 | `go build/test/vet ./pkg/analyzer/javajdt/...` | 验证三连 | 待跑 |
