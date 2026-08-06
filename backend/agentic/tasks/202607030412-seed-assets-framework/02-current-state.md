# 现状分析

## 已有框架

`codesets` 当前状态：

- 真实源码目录位于 `/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/codesets/`。
- 仓库内 `seed-assets/codesets.manifest` 管理导入清单。
- 仓库内 `seed-assets/codesets/` 仅保留占位。
- compose 将仓库内 `seed-assets` 和外部 `codesets` 目录分别挂载到容器。

## 其它资产类型

当前仓库内：

```text
seed-assets/articles/.gitkeep
seed-assets/diagrams/.gitkeep
seed-assets/skills/.gitkeep
```

三类目录暂无真实素材，因此无需移动数据，只需创建外部目录和 manifest 约定。

## 代码现状

`internal/bootstrap/seed_assets.go` 目前只实现 codesets 的导入，articles、diagrams、skills 尚未接入运行时 seed 流程。因此本任务不改变导入行为，只统一存储和挂载框架。
