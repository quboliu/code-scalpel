# commands

| 序号 | 命令/工具 | 用途 | 结果 |
| - | - | - | - |
| 1 | 多个 ls / grep / find | 摸前端页面清单、部署拓扑、seed 机制 | OK，约 60 页面 + 7 语言 seed |
| 2 | `go build ./cmd/server/` | 验证 seed 开关编译 | OK |
| 3 | `git worktree add -b feat/ui-redesign-{hf,linear,vercel,notion,github} ../feat/...` | 建 5 个 worktree | OK |
| 4 | `docker compose -p csui -f deployments/docker-compose.csui.yml up -d --build` | 起隔离 Go-only 栈 | 首轮 8081 占用 + worker sandbox=disabled panic |
| 5 | 改 compose：server 8081→8085、SANDBOX_MODE disabled→none，重新 up | 修复 | 全 healthy |
| 6 | curl login + GET /projects | 验证 Go-only seed | total:1（prometheus, go）✓ |
| 7 | curl -X OPTIONS / GET 带 Origin :3010 | 验证 CORS | 反射 Origin 放行 ✓ |
| 8 | 派 5 个 subagent（background）到各 worktree | 并行做 UI 重设计 + 部署 + 自验 | 进行中 |

注：seed 开关默认 off，不影响主栈；隔离栈与主栈零交集。
