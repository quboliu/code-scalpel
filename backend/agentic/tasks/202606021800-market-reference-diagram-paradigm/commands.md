# commands

task: 202606021800-market-reference-diagram-paradigm

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore 子代理 ×2 | 摸 Reference 现状 + 前端绑定 UI/api client | 精确定位 plumbing |
| 2 | `grep binding_service / findVisibleTemplate` | 定位可见性闸门 | findVisibleTemplate 排除他人 public |
| 3 | `go build ./internal/... ./pkg/api/diagramparadigm/ ./cmd/server/` | S1 编译 | OK |
| 4 | `go test ./pkg/api/diagramparadigm/` | 图范式单测（含 3 Reference） | ok |
| 5 | `go test ./pkg/api/drawchat/` | 消费方回归 | 修 schema 漂移后 ok |
| 6 | `go build ./...` | 全量编译 | OK |
| 7 | `tsc --noEmit`（web/app） | 前端类型校验 S2+S3 | 0 error |
| 8 | `docker compose -p deployments build server frontend` | 构建镜像（后台） | 两镜像 Built |
| 9 | `up -d --no-deps server frontend` | recreate（不碰 DB） | Started，迁移日志确认 |
| 10 | `bash /tmp/verify_reference_e2e.sh` | API e2e（造数据+借用+撤回） | 借用+快照命中；private 撤回单账户失效（预期） |
| 11 | `psql archive 范式 + curl binding` | 单账户用 archive 模拟上游不可见 | upstream_withdrawn=true ✓ |
| 12 | `node verify_ref_ui.cjs`（puppeteer） | Market 借用按钮 + 图详情绑定面板 | 全渲染，0 console error |
| 13 | `bash /tmp/cleanup_reference_test.sh` | 清理测试数据 | 恢复 141/0/0/45 |

备注：单账户 e2e 中 unpublish→private 对 owner 自己仍可见（owner_id 子句），故 withdrawn 跨用户场景由单测 authorID≠borrowerID 覆盖，live 用 archive 验证。
