# commands —— 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore agent | 摸两侧编辑/保存链路 + revision 模型 + DI | 出三方案 A/B/C |
| 2 | AskUserQuestion | 选绑定模型 | 方案 A 回写+打开刷新 |
| 3 | Read service/router/main | 定位 UpdateDocument/createRevision/UpdateContent/WithDocPromoter 接线 | 确认 |
| 4 | Edit ×7（Go） | space WriteBack + 接口签名 + doccollection 接口/字段/UpdateDocument/CreateFromSpaceFile + router 反向注入 + 测试 stub | 成功 |
| 5 | `go build ./...` | 编译 | OK |
| 6 | `go test space/doccollection -run '^$'` | 测试编译（修 stub 签名） | 通过 |
| 7 | gofmt + `go test` | 跑既有 + 新 writeback 单测 | PASS |
| 8 | `docker compose build server` + `up -d server` | 重建重启 | Started |
| 9 | bash /tmp/twoway-e2e.sh（真实 API） | 双向 e2e | 回写 PASS(ver 2→3+MATCH)、打开刷新 PASS |
