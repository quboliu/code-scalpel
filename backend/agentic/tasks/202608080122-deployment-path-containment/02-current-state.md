# 现状

task-id: `202608080122-deployment-path-containment`

## 运行产物证据

- 当前有 27 个 Code Scalpel Compose 容器、16 个 bind mount。
- 仅 `codescalpel-server:/app/seed-assets` 解析到工作区外：仓库内 symlink 最终指向工作区的上级数据目录。
- 主数据经另一个 symlink 解析到当前工作区 `data/code-scalpel`，大小 17G。
- PlantUML 镜像声明 `VOLUME /tmp/jetty`，当前产生一个 `/var/lib/docker/volumes/...` 匿名卷。
- 当前容器 Compose `working_dir` / `config_files` 均位于当前工作区。

## 配置矩阵证据

- 15 组 Compose 组合共解析 191 个宿主路径引用，其中 8 个越界引用均是同一 seed-assets symlink。
- 102 个 bind 解析实例仍采用 `create_host_path=true`，能在 checkout 迁移后无声重建错路径。
- 34 个路径尚未存在，主要是未启动的隔离栈数据目录与密钥。
- monorepo 合并后，Compose 中 `../../data` 和 ops 中“backend 的父目录即工作区”的假设已失效。
- `deploy-frontend-cached.sh`、doctmpl/drawv3 仍指向不存在的 `backend/web/app`。
- systemd 备份单元仍写死 `/opt/code-scalpel`；当前系统未安装或启用该单元。

## 旧目录来源

- 旧目录及 `.api_key`、`example`、`.data` 为 `root:root`，在 2026-06-22 同时创建。
- 本应是文件的 `prometheus.yml` 被创建成目录，证明来自 Compose 短语法 bind source 自动创建。
- Neo4j、MinIO、Postgres、Redis 容器 UID 后续写入数据。
- 历史提交 `9831168d` 与 `a858a8b6` 明确记录：仓库移入 `Aranya/` 后，存量 Docker 栈重建时继续绑定旧 checkout，形成旧空数据目录。
- 当前任何 Docker 容器元数据均不再引用旧路径。
- 用户确认后重查 `/proc/*/cwd`，旧目录占用进程为 0。
