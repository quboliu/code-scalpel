# 命令与工具记录

## 文档信息

- Task ID: 202605210242-fix-advisor-stale-conversation
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep "conversation not found"` | 定位错误抛出位置 | ✅ 命中 pkg/agent/advisor.go |
| 2 | `docker exec postgres psql ... count` | 查 advisor 表行数 | ✅ advisor_conversations 0 行 |
| 3 | `docker logs codescalpel-server \| grep advisor` | 取故障一手日志 | ✅ POST /advisor/chat 500、advisor.go:41 record not found |
| 4 | `git log -- pkg/agent/advisor.go ...` | 核对 advisor 文件改动史 | ✅ 最后改动 67c43b8，本次三提交未碰 advisor |
| 5 | `docker inspect / psql min(created_at)` | 核对数据库初始化时间 | ✅ 全部数据最早 2026-05-20 05:42，早于 skills 任务 |
| 6 | `go build ./...` / `go vet ./pkg/agent/...` | 后端编译/静态检查 | ✅ 通过 |
| 7 | `tsc --noEmit` | 前端类型检查 | ✅ advisor 文件无错 |
| 8 | `docker compose build server frontend` | 重建镜像 | ✅ 见 04-verification.md |
| 9 | `docker compose up -d` | 部署 | ✅ 见 04-verification.md |
| 10 | `verify_advisor.py` | 症状级复现验证 | ✅ 见 04-verification.md |

## 工具记录

- Go 工具链 `go build` / `go vet`
- TypeScript 编译器 `tsc`
- Docker / docker compose（日志、构建、部署）
- PostgreSQL `psql`（表行数与时间戳核查）
- Python（症状级验证脚本）

## 调试纪律说明

本次按 CLAUDE.md「靠证据不靠猜测」执行：先 grep 错误串定位代码、再取
server 日志与数据库行数作为一手证据确认根因，最后以「带失效 conversation_id
发消息」做症状级验证，而非仅凭构建通过判定修复。
