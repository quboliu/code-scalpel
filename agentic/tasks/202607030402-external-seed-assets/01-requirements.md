# 需求分析

## 背景

`seed-assets/codesets/` 当前承载大量测试账号专属源码仓库快照。目录虽然已被 `.gitignore` 忽略，但真实数据仍落在后端仓库工作区内，导致编辑器索引、检索、磁盘统计和 Docker 挂载语义都被大体积测试数据污染。

## 目标

- 将 codeset 真实源码素材迁移到 `/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/codesets/`。
- 仓库内只保留可版本化的项目清单、目录占位和说明文档。
- 后端 seed 逻辑按清单导入 codeset，避免依赖仓库内大目录扫描。
- Docker compose 显式挂载外部 codesets 目录，避免软链在容器内失效。

## 非目标

- 不删除 seed 项目源码本身。
- 不改变 demo/admin 账号语义。
- 不扩展 articles、diagrams、skills 的导入能力。
- 不重构大仓库上传与分析流程。

## 验收

- 外部目录存在，且包含迁移后的 codeset 项目目录。
- 仓库内 `seed-assets/codesets/` 不再保存项目内容。
- `seed-assets/codesets.manifest` 纳入 Git，清单可控制导入顺序和范围。
- `go test ./internal/bootstrap -run SeedAssets -count=1` 通过。
- 相关 compose 文件可通过 `docker compose config` 解析新增挂载。
