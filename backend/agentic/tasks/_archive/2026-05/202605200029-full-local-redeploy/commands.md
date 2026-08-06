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
| 9 | `curl /projects/:id/jobs` 轮询 | 等 gin 代码分析完成 | ✅ success |
| 10 | `curl` 端到端冒烟 + paper 卡生成 | 验图集/文档/生成链路 | ✅ |
| 11 | `ip addr` / `curl http://192.168.67.3:{3000,8080,9000}` | 宿主机可达性审计 | ✅ 端口绑 0.0.0.0 |
| 12 | `grep resolveApiBase / CORS / MINIO_PUBLIC` | 跨机访问配置审计 | ⚠️ 预签名 URL 写死 localhost |
| 13 | Edit `docker-compose.yml` + Write `deployments/.env` | MINIO_PUBLIC_ENDPOINT 改可覆盖 + 设 VM IP | ✅ |
| 14 | `docker compose up -d server` + presigned PUT 往返 | 验跨机上传链路 | ✅ HTTP 200 |

## 说明

- 数据持久化为 bind mount（`deployments/.data/{postgres,neo4j,minio}`），
  `docker compose down -v` 不能清除，需用容器 root 权限 `rm -rf`
- `MigrateTemplateColumnsToDiagramSet` 在 fresh DB 上报 `relation does not exist`
  属预期：迁移在 AutoMigrate 前跑，空库无表，错误被吞（仅对存量库有意义）
- grafana / prometheus / server-memories 数据未清（监控与服务自身状态，非项目数据）
