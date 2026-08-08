# 验证

task-id: `202608080122-deployment-path-containment`

## 脚本与配置

- `bash -n` 通过：新增路径脚本、修改后 ops 与后端部署脚本全部无 shell 语法错误。
- 本机未安装 `shellcheck`，已记录为环境限制；不影响 `bash -n` 和运行验证。
- `systemd-analyze verify` 通过 `cs-backup.service` 与 timer。
- `git diff --check` 通过。
- `make deployment-path-test` 通过：
  - 工作区外绝对路径返回非零；
  - symlink 逃逸返回非零；
  - 缺失 seed-assets fail-closed，不伪造空目录；
  - 只有已批准的持久化 target 能在工作区 `data/` 中受控创建。
- `make deployment-path-check` 通过：15 组 Compose 组合全部能解析，无越界路径，所有 bind 均为 `create_host_path: false`。
- `scripts/check-deployment-paths.sh --live` 通过：27 个项目容器、16 个 bind、0 个 Docker volume，Compose labels 与所有 bind source 均位于当前工作区。

## 数据迁移

- seed-assets 源和目标的 filesystem device 相同，使用 rename 原子迁移。
- 迁移前后 inode 均为 `5243555`，证明未复制、未换数据。
- 迁移前后：`15547912 KiB`、`505610` 个文件、manifest SHA-256
  `b6bd0c9a17817dcee46391e81e146e47b0bba0eb71bcbe9aba342dcac32a92e0`，全部一致。
- 17G 主数据目录未移动；仅将容器 bind 从仓库内 symlink 文本路径切换为工作区直接路径。

## 运行数据对账

| 指标 | 切换前 | 切换后 | 结论 |
| --- | ---: | ---: | --- |
| Postgres users | 63 | 63 | 一致 |
| Postgres projects | 170 | 170 | 一致 |
| schema_migrations | 47 | 47 | 一致 |
| Postgres jobs | 1096 | 1097 | server bootstrap 对一个已有项目新建 1 次 analyzer retry；无新项目、无源码重传 |
| Neo4j nodes | 3,703,534 | 3,703,534 | 一致 |
| Neo4j relationships | 3,901,793 | 3,901,793 | 一致 |
| MinIO buckets | 1 | 1 | 一致 |
| MinIO objects | 1,764 | 1,764 | 一致 |

新增 analyzer retry 最终状态为 failed，原因是分析器退出码 2 / 超过重试；日志无路径不存在或 mount 错误。其余 bootstrap 记录均为 `project_created=false`、`source_uploaded=false`、`job_created=false`。

## 真实端点

- `codescalpel-server`、Postgres、Neo4j、MinIO、Redis 全部 running + healthy。
- `GET :8080/health` 返回 `200` 与 healthy JSON。
- 真实登录取 Bearer token 后请求 `/api/v1/projects` 成功，首页返回 20 条。
- PlantUML `:8180` 返回 302，Prometheus `:9090/-/ready` 返回 200，Grafana `:3001/login` 返回 200。
- PlantUML inspect 为 `Mounts=[]` 且 `HostConfig.Tmpfs={"/tmp/jetty":""}`；旧匿名卷无容器引用后已精确删除。
- 正式前端容器 ID 和 `StartedAt=2026-08-08T04:05:26Z` 在切换前后一致，证明 `:3000` 未重启。

## 清理结果

- 仓库内 `data/` 的两个 symlink bridge 已删除；该空目录也已 `rmdir`。
- 用户点名的 518MB 旧 `code-scalpel` 残留已删除，不可恢复；其直接空父目录已删除。
- 更上层父目录含其他内容，按安全边界保留，未读取或修改其他内容。
- 活跃部署面和本任务文档无开发者主目录绝对路径。
