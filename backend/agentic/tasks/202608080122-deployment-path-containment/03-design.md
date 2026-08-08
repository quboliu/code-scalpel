# 设计

task-id: `202608080122-deployment-path-containment`

## 路径不变量

1. `REPO_ROOT` 由脚本位置推导为 monorepo 根。
2. `CS_WORKSPACE_ROOT` 默认为 `REPO_ROOT` 的父目录；允许环境变量覆盖，但覆盖后必须仍包含 `REPO_ROOT`。
3. 主栈、隔离栈、seed-assets 和备份等项目数据均从 `CS_WORKSPACE_ROOT/data/` 派生，并允许对应 `CS_*_DIR` 覆盖。
4. 任何 host path 先做 `realpath -m`；如果不是 `CS_WORKSPACE_ROOT` 自身或其后代，立即拒绝。symlink 逃逸也会被拒绝。

## 单一部署入口

- 新增根级 Compose wrapper，统一导出路径环境变量、解析 Compose JSON、校验路径与调用 Docker Compose。
- `up` / `run` 之前，仅对已解析且位于 `CS_WORKSPACE_ROOT/data/` 的缺失 bind source 执行 `mkdir -p`。
- seed-assets、密钥、配置文件、build context 必须事先存在，不会自动伪造。
- Makefile、ops、test-stack 与缓存构建脚本统一走 wrapper。

## Compose 硬门

- 所有 host bind 改为长语法，显式 `bind.create_host_path: false`。
- 所有 `../../data` 默认值修正为 monorepo 合并后的 `../../../data`；wrapper 正常路径会导出绝对 `CS_*_DIR`，相对 fallback 用于便携直接解析。
- doctmpl/drawv3 前端 build context 改为 monorepo `frontend/`，并允许 `CS_FRONTEND_DIR` 覆盖。
- PlantUML 为 `/tmp/jetty` 配置 tmpfs，覆盖镜像声明的匿名卷。

## 数据切换

1. 切换前记录容器健康、Postgres 表计数、Neo4j 节点/边计数、MinIO bucket 与目录大小基线。
2. seed-assets 源与目标同文件系统，使用原子 rename 迁入 `CS_WORKSPACE_ROOT/data/code-scalpel-seed-assets`。
3. 使用 wrapper 定向重建有 bind 或 PlantUML 卷变化的后端服务，不重建 `:3000` 前端。
4. 检查实际 inspect 与 endpoint，再删除两个 symlink bridge。
5. 最后重查旧目录无 Docker 引用、无 cwd 占用，然后精确删除旧 518MB 目录；仅对已空的父目录执行 `rmdir`。

## 风险与缓解

- **持久化数据指向错误**：切换前后同时核对 realpath、大小和数据库计数；不移动 17G 主数据。
- **seed-assets 迁移中断**：同文件系统 rename 为原子操作；重建 server 前验证 manifest 与目录。
- **服务短暂不可用**：只重建受影响后端服务，分基础设施、server/观测、PlantUML 三批。
- **旧目录误删**：删除前同时满足精确路径、无 mount metadata、无 cwd holder、新栈已验证四个条件。

## 回滚

- 代码：回退本任务提交后用原 Compose 重建受影响服务。
- seed-assets：在删除旧 symlink 前可原子 rename 回原位并恢复 symlink；验证后也可用同样方式回退。
- 主数据：始终是同一 `data/code-scalpel` 目录，无需数据拷贝回滚。
- 旧残留：经用户明确授权删除，且它已不属于有效数据；删除后不可回滚。

## 灰度与监控

- 先以 `config` 审计全矩阵，不改变运行栈。
- 再迁移 seed-assets，验证现有 server 读取未中断。
- 然后分批重建并逐批观测 `docker compose ps`、health endpoint、容器日志与数据库计数。
- 最后运行全量静态配置审计、live inspect 审计和旧路径反向扫描。
