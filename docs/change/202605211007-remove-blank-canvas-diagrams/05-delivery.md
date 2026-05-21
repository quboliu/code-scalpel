# 交付总结与闭环（S 级）

## 文档信息

- Task ID: 202605211007-remove-blank-canvas-diagrams
- 日期: 2026-05-21
- 任务分级: S 级

## 一、变更说明

### 改了什么 / 为什么

删除两张无价值的内置「空白画布」图（`空白画布（Draw.io）`、
`空白画布（Excalidraw）`）——空白模板、无缩略图、占位噪音，用户判定无
存在必要。

### 改动了哪些文件

| 文件 | 变更 |
| --- | --- |
| `internal/bootstrap/seed_diagrams.go` | 从 `builtinDiagrams` 切片移除 excalidraw / drawio 两个「空白画布」条目（约 17 行），留一行注释说明 |

现网数据库 `diagram_sets` 表对应 2 个 builtin 行经直接 SQL 删除（builtin
行 service 层只读；FK 级联删除其 tags / embeddings / versions）。

### 配置 / 接口 / 数据变更

- 无接口、库结构、配置变更。
- 数据变更：`diagram_sets` 删除 2 行 builtin（143 → 141）。

### 回滚预案

- `git revert` 本次提交即恢复 seed 条目；下次启动 `EnsureSystemDiagrams`
  会自动重新插入这 2 行。无破坏性操作。

### 已知限制

- 无。

## 二、闭环验收

### 需求是否完成

已完成。

### 验收项核对

| # | 验收标准 | 状态 | 证据 |
| --- | --- | --- | --- |
| 1 | seed 条目移除 | ✅ | `seed_diagrams.go` 已删 2 条目，`go build` 通过 |
| 2 | 现网 DB 行删除 | ✅ | `DELETE 2`；`空白画布%` 查询计数 0 |
| 3 | 重部署不再重新生成 | ✅ | server 重启后 `EnsureSystemDiagrams` 跑过，`空白画布%` 仍为 0 |

### 验证证据

- `go build ./...` 通过；server 镜像重建并重新部署。
- 删除后 `select count(*) ... where name like '空白画布%'` = 0。
- server `restart` 后（`EnsureSystemDiagrams` 已执行）该计数仍为 0，
  确认不会被重新 seed。
- 全库状态：140 ready / 1 failed（剩余 1 failed 为 `任期号的变更`
  空文件，见 task 202605210946 记录）。

### 上线建议 / 是否可发布

- 已通过验证，**可发布**，server 已部署。

### 后续待办

- 无。
