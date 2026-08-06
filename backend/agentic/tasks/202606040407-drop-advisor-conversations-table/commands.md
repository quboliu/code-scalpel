# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git log/status/diff` | 摸清上一轮工作与遗留项 | 工作树 clean，定位 3 个遗留项 |
| 2 | Explore subagent ×2 | 排查 advisor_conversations 收口现状 / browse 二阶段 / 污染 doc | 给出结论；Claude 复核发现 subagent 漏 3 个坑 |
| 3 | `docker compose ps` + grep docker-compose | 找 live stack 与 DB 连接 | postgres 宿主 5433 |
| 4 | `psql` coverage 校验（只读） | 安全闸门：旧头是否全在统一 store | 12↔12，0 丢失/0 缺口/0 标题缺口 |
| 5 | `psql` last_message_at 校验 | recency 是否在统一 store 维护 | 12/12 非空，统一头更新鲜 |
| 6 | `grep AdvisorConversation/advisor_conversations` 全仓 | 确认无遗漏触点 | 仅 advisor.go/bootstrap/main.go/models |
| 7 | Edit ×（advisor.go / bootstrap / main.go） | 实施 6 处变更 | 完成 |
| 8 | `go build ./pkg/agent/... ./internal/bootstrap/... ./cmd/server/...` | 编译检查 | 通过 |
| 9 | `gofmt -l` + `go vet` | 静态检查 | 干净 |
| 10 | `go test ./pkg/agent ./internal/bootstrap -count=1` | 新增 seam/守卫测试 + 全包回归 | 通过 |
| 11 | `psql` drop 前状态记录 | 表存在 12 行 | 记录 |
| 12 | `docker compose build server` | 构建 server 镜像 | 通过 |
| 13 | `docker compose up -d --no-deps server` | 部署触发 drop | 表 drop，cody 头 12 完好 |
| 14 | `docker logs` grep drop/backfill | 确认 drop 与守卫日志 | DropAdvisorConversationsTable 执行 |
| 15 | `docker compose restart server` ×1 | 第二次重启验幂等 | 守卫 skip，表不重建，healthy |
| 16 | `curl` login + advisor conversations 端点 | 真实 endpoint 症状级验证 | List/Get/Delete/新建 全通过 |

说明：登录凭证（admin 默认种子密码）仅经 shell 环境变量内联传入 curl，未 echo / 未落盘明文；token 未打印。
