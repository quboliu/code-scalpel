# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Read `pkg/artifact/{handlers,types,prompt}.go` | 摸清 ProfileHandler 真实链路与证据结构 | 确认 evidence 已含包+边，无需新图谱查询 |
| 2 | `grep mermaid/flowchart pkg/artifact` | 查有无现成 deterministic mermaid builder | 无；DiagramHandler 是 LLM 画图 |
| 3 | 新增 `mermaid.go` + `mermaid_test.go`、改 `handlers.go` | 实现确定性图谱→Mermaid 注入 | 见 03/05 |
| 4 | `go build ./pkg/artifact/...` / `go vet` | 编译 + 静态检查 | OK |
| 5 | `go test ./pkg/artifact/ -run Mermaid\|ArchitectureDiagram -v` | 单测 | 9 用例全绿 |
| 6 | `go test ./pkg/artifact/` + `go build ./...` | 全包 + 全仓回归 | OK，未破既有 |
| 7 | `docker compose -f deployments/docker-compose.yml build worker`（后台）| rebuild 含 pkg/artifact 的 worker 镜像 | exit 0，镜像 02:51 |
| 8 | `docker exec codescalpel-postgres psql …` | 查项目 id / profile 现状 | dogfood=971fb8c1, zod=ba927a56 |
| 9 | `docker compose ... up -d --no-deps worker generation-worker` | 用新镜像 recreate | Started |
| 10 | `curl POST /api/v1/auth/login` | 取 demo admin token（不回显） | token len 327 |
| 11 | `curl POST /projects/{id}/artifacts/tracks/profile/rerun` ×2 | 触发 dogfood/zod 重生成 | dispatched:true |
| 12 | DB 轮询 artifact_runs.status（后台 until-loop）| 等两 run 终态 | both succeeded |
| 13 | `psql` 查 artifact_meta->architecture_diagram | 结构化证据 | dogfood 27/60(trunc)、zod 13/12，injected |
| 14 | `psql` 按 space_item_id 取 content_text + grep mermaid 标识 | 产物内容证据 | 两者均含架构章节 + mermaid，边数对账一致 |

> 排查：按 profile_role 取 "最新" revision 一度取到同项目旧 analysis_version 的 sibling item（无 mermaid），误判未注入；改按 run 的 space_item_id 定位后坐实。失败尝试：用 server 容器 POST mermaid-renderer 校验渲染——server 无 curl/python，放弃（mermaid 结构已确认合法，前端渲染为既有能力）。
