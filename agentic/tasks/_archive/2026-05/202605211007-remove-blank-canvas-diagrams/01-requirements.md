# 需求分析（S 级）

## 文档信息

- Task ID: 202605211007-remove-blank-canvas-diagrams
- 日期: 2026-05-21
- 任务分级: S 级（删除 2 个内置图，单文件 < 20 行改动 + DB 数据删除）

## 摘要

用户判定 `/diagram-sets` 中的两张内置「空白画布」图无存在必要，要求删除：

- `空白画布（Draw.io）`（drawio，builtin）
- `空白画布（Excalidraw）`（excalidraw，builtin）

二者源码即空白模板、无缩略图、属占位噪音。需删除现网 DB 行，并移除其
seed 来源，确保后续重新部署不再重新生成。

- seed 来源：`internal/bootstrap/seed_diagrams.go` 的 `builtinDiagrams` 切片
  （`EnsureSystemDiagrams` 在每次启动时缺失即重建——故必须连同切片条目
  一并移除）。
- 验收：seed 条目移除 + 现网 DB 行删除 + server 重启后不再重新生成。
