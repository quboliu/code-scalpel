# 命令与工具记录

task: 202606030517-cody-conversation-memory

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep AutoMigrate / ContentBlock / sqlite` | 定位 AutoMigrate 集中处、ContentBlock 类型、sqlite 测试模式 | 成功，定位 cmd/server/main.go:120、pkg/agent/messages.go、engine_recovery_test.go |
| 2 | `go list -m gorm.io/datatypes` | 检查 datatypes 是否已是依赖 | 失败：not a known dependency（确认需新增） |
| 3 | `go get gorm.io/datatypes@latest` | 添加 datatypes.JSON 依赖（契约要求 Content datatypes.JSON） | 成功，added v1.2.7（含 mysql/edwards25519 transitive indirect） |
| 4 | `go build ./...` | Step 0a 全量构建 | 成功 EXIT=0 |
| 5 | `go test ./pkg/agent/... ./internal/models/...` | 跑相关包单测 | 成功，全 ok（pkg/agent、tools、drawtools、internal/models） |
| 6 | `go test ./pkg/agent/ -run 'TestGetOrCreate.../TestAppendMessage.../TestLoadHistory...' -v` | 验证三个新 store 测试 | 4 PASS（GetOrCreate 复用/新建、AppendMessage leaf/parent 链、LoadHistory 全轨迹正序、空会话） |
| 7 | `go vet ./pkg/agent/... ./internal/models/...` | 静态检查 | 干净 EXIT=0 |
| 8 | `gofmt -l <新建/改动文件>` | 格式检查 | 干净（无输出） |
| 9 | `go mod tidy` | 整理 datatypes 引入后的 go.mod/go.sum | 成功；build+test 复跑仍全绿 |
