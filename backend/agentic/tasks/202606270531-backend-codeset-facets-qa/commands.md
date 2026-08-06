# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short` | 确认后端工作区初始状态 | 通过，输出为空 |
| 2 | `rg --files ...` / `rg -n ...` | 定位项目列表、图谱、QA、迁移和测试入口 | 通过 |
| 3 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 通过，得到 `202606270531` |
| 4 | `go test ./pkg/api/graph -run 'TestAskQuestionUnifiedJSONPreservesEnglishDeltaSpaces'` | 复现 B2 QA 英文 delta 拼接问题 | 失败，答案为 `ZodErrorisa structured error` |
| 5 | `go test ./pkg/graph/query/neo4jstore -run 'TestMapFileGraphResultPreservesFields'` | 复现 B1 file graph 缺 stable id 字段 | 失败，`StableID` 字段不存在 |
| 6 | `gofmt -w ...` | 格式化改动 Go 文件 | 通过 |
| 7 | `go test ./pkg/api/project` | 验证项目列表 DTO、enrichment、过滤/排序 | 通过 |
| 8 | `go test ./pkg/api/graph` | 验证 QA、file-declarations 和图谱 API readmodel | 通过 |
| 9 | `go test ./pkg/graph/query/neo4jstore` | 验证 Neo4j readmodel adapter | 通过 |
| 10 | `go test ./cmd/server` | 验证 server AutoMigrate 列表改动可编译 | 通过，无测试文件 |
| 11 | `go test ./pkg/graph/neo4j` | 验证 Neo4j client 包 | 通过 |
| 12 | `go test -count=1 ./pkg/api/project ./pkg/api/graph ./pkg/graph/query/neo4jstore ./pkg/graph/neo4j ./cmd/server` | 最终相关包组合验证，禁用缓存 | 通过 |
