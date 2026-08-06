# 命令与工具记录

## 文档信息

- Task ID: 202605211007-remove-blank-canvas-diagrams
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep -rn '空白画布' --include='*.go'` | 定位 seed 来源 | ✅ seed_diagrams.go builtinDiagrams |
| 2 | `go build ./...` | 编译检查 | ✅ 通过 |
| 3 | `docker compose build server` | 重建 server 镜像 | ✅ Built |
| 4 | `docker compose up -d server` | 重新部署 | ✅ |
| 5 | `psql ... codeset_diagram_sets` | 删除前核查 FK 引用 | ✅ 无 codeset 绑定 |
| 6 | `psql DELETE FROM diagram_sets ...` | 删除 2 个 builtin 行 | ✅ DELETE 2 |
| 7 | `psql count where name like '空白画布%'` | 核查已删除 | ✅ 0 |
| 8 | `docker compose restart server` | 重启验证不被重新 seed | ✅ |
| 9 | `psql count`（重启后） | 确认不再重新生成 | ✅ 仍为 0 |

## 工具记录

- Go 工具链 `go build`
- Docker / docker compose
- PostgreSQL `psql`

## 说明

按 CLAUDE.md 调试纪律：删除前先 grep 定位 seed 来源、确认 FK 无引用；
删除后以「server 重启跑一次 EnsureSystemDiagrams 仍为 0」作症状级验证，
确认删除在重部署后依然成立。
