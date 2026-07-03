# 方案设计

## 最终方案

复用 codesets 的外置框架，将四类资产统一到同一个外部根：

```text
/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/
  codesets/
  articles/
  diagrams/
  skills/
```

仓库内只保存：

```text
seed-assets/
  codesets.manifest
  articles.manifest
  diagrams.manifest
  skills.manifest
  codesets/.gitignore
  articles/.gitignore
  diagrams/.gitignore
  skills/.gitignore
```

## Manifest 约定

- `codesets.manifest`：一行一个源码仓库目录名，已被运行时使用。
- `articles.manifest`：一行一个 article folder 名；folder 内建议保存 `*.md` 和图片资源。
- `diagrams.manifest`：一行一个图文件名或图集合目录名；具体导入语义留给后续切片。
- `skills.manifest`：一行一个 skill folder 名；具体导入语义留给后续切片。

空行和 `#` 注释保留为通用约定。

## Compose 挂载

每个需要 seed-assets 的 server 服务使用嵌套只读挂载：

```text
${CS_SEED_ASSETS_HOST_DIR:-../seed-assets} -> /app/seed-assets
${CS_SEED_CODESETS_HOST_DIR:-../../../../Data/code-scalpel-seed-assets/codesets} -> /app/seed-assets/codesets
${CS_SEED_ARTICLES_HOST_DIR:-../../../../Data/code-scalpel-seed-assets/articles} -> /app/seed-assets/articles
${CS_SEED_DIAGRAMS_HOST_DIR:-../../../../Data/code-scalpel-seed-assets/diagrams} -> /app/seed-assets/diagrams
${CS_SEED_SKILLS_HOST_DIR:-../../../../Data/code-scalpel-seed-assets/skills} -> /app/seed-assets/skills
```

## 回滚

- 移除新增的三个 manifest 和三个 `.gitignore`。
- 移除 compose 中 `articles/diagrams/skills` 三个外部挂载。
- 外部空目录可保留，不影响运行。
