# 现状
根 Makefile 统一入口；scripts/deployment-paths.sh 将 BUILD 写死为旧个人路径且拒绝覆盖，Compose 模板与文档也使用旧路径。前端以 scripts/frontend.sh 镜像源码到 BUILD；后端为 Go 1.25.11，依赖 PostgreSQL/Neo4j/Redis/MinIO。worker 为 Debian 13 arm64、4 CPU/8 GiB，无 Docker，系统盘已正常关机后由 20 GB 扩至 80 GB，guest 已自动扩容。源码在共享盘 /workspace/projects/code-scalpel。部署脚本改动按 P 级记录。
