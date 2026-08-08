# 需求

task-id: `202608080122-deployment-path-containment`

任务级别：P。涉及生产同源容器、17G 持久化数据、15G seed-assets 与历史错路径残留。

## 用户目标

1. Code Scalpel 项目自己定义的容器宿主路径、持久化目录、配置与运维路径必须落在当前工作区内。
2. 禁止把开发者主目录或某一次 checkout 绝对路径写死在仓库。
3. 通过可移植的目录推导和环境变量提供灵活性，但任何覆盖值都必须经过 realpath 越界检查。
4. 禁止 Docker Compose 对不存在的 bind source 静默创建目录。
5. 追溯并清理用户点名的“缺少 `Aranya/` 层级”历史残留目录，不影响当前有效数据。
6. 保持主数据完整；迁移 seed-assets 时不复制、不进 Git、不暴露 payload 名称。
7. 实施后部署到当前容器栈，使用真实 endpoint 与 Docker inspect 闭环。

## 验收条件

- 所有跟踪的 Compose 组合能完成 `config` 解析。
- 所有 build context、bind source、env file、config/secret file 的解析路径位于当前工作区内。
- 所有 bind 显式 `create_host_path: false`。
- 缺失的可写数据目录只能由路径守卫在工作区 `data/` 下创建；配置、密钥、seed-assets 缺失时 fail-closed。
- 当前 27 个项目容器的 Compose labels 和 bind sources 无工作区外路径。
- PlantUML `/tmp/jetty` 不再产生匿名 Docker 卷。
- `:8080` 真实健康端点与用户路径通过，关键数据计数与改动前基线一致。
- `:3000` 正式前端不重启。
- 旧 518MB 残留目录已删除，其父目录若为空则一并 `rmdir`。

## 边界

Docker daemon 的镜像层、容器可写层与全局 data-root 由 Docker 管理，不属于项目定义的宿主 bind 路径。本任务不迁移系统级 `/var/lib/docker`。
