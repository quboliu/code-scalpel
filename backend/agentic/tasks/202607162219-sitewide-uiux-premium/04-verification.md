# 04 部署与验证：全站 UI/UX 商业化精修（后端切片）

- **task-id**：202607162219-sitewide-uiux-premium

## 已完成验证

- `go build ./...`：通过。
- `go vet ./pkg/graph/...`：通过。
- 后端 server 镜像已重新构建并部署至 live。
- 监控页族 8 次连续真实导航复测：429 为 0，浏览器 console error 为 0。
- SCHEMA endpoint：索引前约 5193ms；live 建立单属性索引后约 104ms，约 50 倍改善。
- `SHOW INDEXES` 与真实查询确认单属性 `project_id` 索引生效。

## 提交前门禁

- `make gate`：本轮 commit 前重新执行并通过。OpenAPI drift、`go vet`、golangci-lint、三二进制构建、全量 Go 测试与覆盖率棘轮均为绿；总覆盖率 47.2%，门槛 45%。golangci-lint 输出一条 generated-file filter 路径 warning，但最终为 `0 issues`，不影响门禁结论。
