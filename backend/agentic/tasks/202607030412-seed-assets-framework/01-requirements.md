# 需求分析

## 背景

上一轮已将 `seed-assets/codesets` 改造成“仓库内 manifest + 外部真实目录 + compose 显式挂载”的框架。用户要求 `seed-assets/` 中其它资产形式也按同一框架管理。

## 目标

- 将 `articles`、`diagrams`、`skills` 三类 seed 资产纳入同一外部目录框架。
- 仓库内只保留 manifest、占位文件和说明文档。
- Docker compose 显式挂载外部资产目录，避免软链和仓库内大文件。
- 保留现有代码行为：目前只有 `codesets` seed 导入已实现，其它类型只铺设目录/清单约定。

## 非目标

- 不实现 articles、diagrams、skills 的实际导入逻辑。
- 不移动 `seed-assets/open-source-databases.md`；该文件是 codeset 语料清单文档，不是 article seed 内容。
- 不重启 live server。

## 验收

- 外部目录存在：
  - `/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/articles/`
  - `/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/diagrams/`
  - `/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/skills/`
- 仓库内新增 `articles.manifest`、`diagrams.manifest`、`skills.manifest`。
- 三个仓库内占位目录忽略真实内容，只保留 `.gitignore/.gitkeep`。
- 相关 compose 文件包含四类外部资产目录的显式挂载。
- compose config 和 bootstrap 单测通过。
