# 03-design.md

## 方案

本任务不新增功能，只做最终闭环：

- 以 canonical PRD 矩阵作为能力闭环依据。
- 以 Stage 11 完整回归作为最终 smoke 依据。
- 以本任务作为总 commit 的 `task:` 对应目录。
- commit 后回写并关闭 Issue #30。

## 回滚

如提交后发现问题，按单个 commit 回滚；功能数据表使用既有 AutoMigrate 和已存在模型，未引入独立迁移脚本。
