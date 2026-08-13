# 需求与验收口径

task-id：`202608130423-build-boundary-migration`

## 目标

将 Code Scalpel 的本机构建、依赖、部署、测试与持久化状态从 Aranya 源码工作台迁移到
`/home/muxunting/WorkSpace/BUILD/projs/code-scalpel/`，使日常备份 Aranya 时不再包含这些
大体积、高频变化或可再生数据。

## 本轮授权范围

- 停止所有 Code Scalpel 容器，但不影响 CodeJym 等其他项目。
- 保留并迁移现有数据库、对象存储、监控、缓存、memory 和 seed assets，不执行数据重置。
- 删除 Code Scalpel 已确认过时的自建镜像与停止容器遗留的无 tag 镜像；保留当前 Compose
  所引用的自建镜像及共享基础镜像。
- 修改 Compose、运维脚本、路径硬门、示例配置与现行工程文档，使默认路径直接落到 BUILD。
- 将仓库内确认属于本机生成物的依赖、构建、缓存、测试结果和备份迁出。早期迁移曾使用指向
  BUILD 的兼容软链接；后续容器路径审计收紧为 Aranya 零链接，前端改由 BUILD 镜像工作区执行。

## 验收标准

1. 不再有 `codescalpel-*` 容器运行或残留。
2. Code Scalpel 的持久化数据和 seed assets 已完整迁入 BUILD，Aranya 原数据目录不再存在。
3. 默认 Compose 配置中的持久化 bind mount 全部解析到 BUILD；源码/build context 仍指向仓库。
4. 路径硬门拒绝 BUILD 项目边界以外的可变状态路径，也拒绝软链接逃逸。
5. Aranya 中已确认的本机生成目录和指向 BUILD 的兼容软链接均不存在。
6. 不删除 Docker volume，不执行全局 prune，不停止或删除其他项目资源。
