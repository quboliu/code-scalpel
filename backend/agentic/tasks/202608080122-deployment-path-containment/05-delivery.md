# 交付

task-id: `202608080122-deployment-path-containment`

## 已交付

1. 新增 `scripts/deployment-paths.sh`：从 checkout 自动推导 monorepo/工作区，规范化 `CS_*_DIR` 并拒绝 realpath/symlink 越界。
2. 新增 `scripts/compose.sh`：作为单一 Compose 入口，执行配置解析、host path 硬门与受控数据目录创建。
3. 新增静态/live 审计和负向测试，并提供 `make deployment-path-check` / `make deployment-path-test`。
4. 所有 Compose host bind 已改为长语法 `create_host_path: false`；工作区、主栈与各隔离栈仍可通过环境变量覆盖。
5. 修正 monorepo 合并后的 data 目录层级、前端 build context、ops、test-stack、space 验收、缓存构建和备份路径。
6. systemd 单元不再内嵌 checkout 路径，改从 `%E/code-scalpel/backup.env` 取 `CS_REPO_ROOT`。
7. seed-assets 已原子迁入工作区顶层 `data/`，不进 Git；主数据未移动。
8. 受影响后端服务已分批重建；PlantUML 改用 tmpfs 并删除旧匿名卷。
9. 仓库内两个 symlink bridge、空 `data/` 目录与旧 518MB Docker 残留已删除。

## 运行状态

- 主数据库、图、对象存储与 seed-assets 已完成完整性对账。
- 27 个项目容器的实际宿主路径审计通过，16 个 bind 全在当前工作区，0 个 Docker volume。
- API 健康、真实登录+项目列表、PlantUML、Prometheus、Grafana 端点均通过。
- `:3000` 前端容器未重启。

## 删除与恢复性

- 旧 518MB 残留与 PlantUML 旧匿名卷已删除，不可恢复。
- seed-assets 是同文件系统 rename，如需回滚目录布局，可在停止 server 后原子 rename 回原位；当前无此必要。
- 17G 主数据始终位于同一目录，未做复制或迁移。

## 系统级边界

Docker daemon 的镜像层与容器可写层仍属于系统全局 data-root。本任务保证的是 Code Scalpel 定义的 host bind、持久化数据、配置、seed-assets 和运维产物不越出当前工作区，不改动全局 Docker data-root。
