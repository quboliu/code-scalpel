# 现状分析

## 当前实现

- `internal/bootstrap/seed_assets.go` 读取 `CS_SEED_ASSETS_DIR`，默认 `/app/seed-assets`。
- codeset 导入逻辑直接扫描 `<root>/codesets` 的直接子目录。
- 每个目录会被临时打包为 zip，再上传到对象存储并创建分析 job。
- `zipDirectoryArchiveFile` 会跳过 `.git`、`node_modules`、`build`、`target` 等常见生成目录。

## 部署挂载

以下 compose 文件把仓库内 `../seed-assets` 只读挂到容器 `/app/seed-assets`：

- `deployments/docker-compose.yml`
- `deployments/docker-compose.perf.yml`
- `deployments/docker-compose.doctmpl-verify.yml`
- `deployments/docker-compose.test-stack.yml`
- `deployments/docker-compose.csui.yml`

## 问题

- codeset 大目录在仓库工作区内，即使被 Git 忽略，也会干扰本地工具。
- 只在仓库内放软链不可取：容器看到的是容器文件系统路径，宿主机绝对软链目标不一定存在。
- 当前没有 Git 管理的 codeset 清单，新增/移除 seed 项目的意图只能靠目录内容隐式表达。
