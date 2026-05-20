# 命令与工具记录

## 文档信息

- Task ID: 202605200029-full-local-redeploy
- 日期: 2026-05-20

## 命令记录

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `ls Makefile / deployments / scripts` + `grep volumes` | 摸部署机制 | ✅ bind mount `.data/` |
| 2 | `docker compose down` | 停全部容器 | ✅ |
| 3 | `docker run --rm -v .data:/wipe alpine rm -rf postgres neo4j minio` | 清空应用数据(容器 root 权限) | ✅ |
| 4 | `docker compose build` | 重建全部镜像(server/worker/frontend/d2-renderer) | ✅ |
| 5 | `docker compose up -d` | 启动整个栈 | ✅ 13 容器 |
| 6 | `docker logs codescalpel-server` | 验 bootstrap seed 日志 | ✅ |
| 7 | `psql COUNT(*)` 各 seed 表 | 验内置数据载入 | ✅ 143 图集 / 20 文档 / 6 卡组 |
| 8 | `SERVER=http://localhost:8080 bash scripts/seed-gin-codeset.sh` | 载入 gin 样例 | ✅ project d90cc154 |
| 9 | `curl /projects/:id/jobs` 轮询 | 等 gin 代码分析完成 | （见 04 部分） |
| 10 | `curl` 端到端冒烟 | 验图集/文档/paper 卡 | （见 04 部分） |

## 说明

- 数据持久化为 bind mount（`deployments/.data/{postgres,neo4j,minio}`），
  `docker compose down -v` 不能清除，需用容器 root 权限 `rm -rf`
- `MigrateTemplateColumnsToDiagramSet` 在 fresh DB 上报 `relation does not exist`
  属预期：迁移在 AutoMigrate 前跑，空库无表，错误被吞（仅对存量库有意义）
- grafana / prometheus / server-memories 数据未清（监控与服务自身状态，非项目数据）
