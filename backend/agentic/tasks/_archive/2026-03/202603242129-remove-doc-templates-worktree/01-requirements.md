# 01 需求分析

## 文档信息

- Task ID: 202603242129-remove-doc-templates-worktree
- 需求标题: 清理 doc-templates detached HEAD worktree
- 日期: 2026-03-24
- 负责人: Codex
- 关联需求/工单: 无

## 1. 需求背景

### 1.1 业务背景

- 当前主仓库存在一个额外挂载的 Git worktree，目录为 `/home/quboliu/WorkSpace/code-scalpel-doc-templates`。

### 1.2 触发原因

- 用户明确要求清理该 worktree。

### 1.3 当前痛点

- 多余 worktree 会增加本地仓库维护成本，并可能导致误操作。

## 2. 目标与非目标

### 2.1 目标

- 从当前 Git 仓库中移除 `/home/quboliu/WorkSpace/code-scalpel-doc-templates` worktree。
- 确认 Git worktree 列表中不再出现该目录。

### 2.2 非目标

- 不修改业务代码逻辑。
- 不整理或迁移该 worktree 内未跟踪文件内容。

## 3. 输入与输出

### 3.1 输入

- 用户输入: 清理指定 worktree。
- 系统输入: `git worktree list --porcelain`、目标目录状态、目标 worktree 工作区状态。
- 依赖输入: 本地 Git 仓库元数据。

### 3.2 输出

- 页面/接口输出: 无。
- 数据输出: Git worktree 元数据更新。
- 日志/指标输出: 命令执行与验证记录。

## 4. 影响范围

### 4.1 涉及模块

- Git worktree 管理。

### 4.2 涉及接口

- 无。

### 4.3 涉及配置

- 无。

### 4.4 涉及数据/存储

- 删除目标 worktree 目录及其未提交工作区内容。

### 4.5 涉及部署/运维

- 本地仓库运维操作。

## 5. 约束条件

- 技术约束: 必须通过 Git worktree 命令移除，避免直接手动删目录导致元数据残留。
- 时间约束: 需在当前会话内完成闭环。
- 兼容性约束: 不影响主 worktree `/home/quboliu/WorkSpace/code-scalpel`。
- 安全/权限约束: 目标 worktree 中存在未跟踪文件，移除时需明确承担删除该文件的结果。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 目标 worktree 中存在未跟踪文件 | 文件会随强制移除一起丢失 | 中 | 按用户“清理”意图执行强制移除，并在交付中记录 |
| 误删主 worktree 或错误目录 | 影响当前仓库正常开发 | 低 | 先核对 `git worktree list --porcelain` 与目录路径，再执行删除 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 目标 worktree 已移除 | `git worktree list --porcelain` 不再包含目标目录 |
| AC-2 | 目标目录已清理 | `ls` 或同类检查确认目录不存在 |

## 8. 结论

- 是否进入现状分析: 是，采用简化流程直接记录于交付总结中
- 需确认事项: 无
- 是否存在阻塞: 无
