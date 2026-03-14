# 05 修改说明

## 文档信息

- Task ID: 202603100658-agents-refactor-principle
- 需求标题: 补充 AGENTS.md 中关于重构与兼容逻辑的约束
- 日期: 2026-03-10
- 负责人: Codex

## 1. 改了什么

- 在 `AGENTS.md` 的“第四步：代码改动约束”中新增两条规则。
- 新增本次任务所需的 6 份流程交付文档。

## 2. 为什么这么改

- 将用户补充的执行原则固化到仓库规范中，避免后续任务因过度保守而维持低质量实现。
- 明确兼容逻辑清理边界，减少历史包袱持续污染代码仓库。

## 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `AGENTS.md` | 修改 | 补充允许按最优设计重构和禁止保留无业务必要旧兼容逻辑的约束 |
| `docs/change/202603100658-agents-refactor-principle/01-requirements.md` | 新增 | 需求分析文档 |
| `docs/change/202603100658-agents-refactor-principle/02-current-state.md` | 新增 | 现状分析文档 |
| `docs/change/202603100658-agents-refactor-principle/03-design.md` | 新增 | 方案设计文档 |
| `docs/change/202603100658-agents-refactor-principle/04-verification.md` | 新增 | 验证文档 |
| `docs/change/202603100658-agents-refactor-principle/05-change-summary.md` | 新增 | 修改说明文档 |
| `docs/change/202603100658-agents-refactor-principle/06-closure.md` | 新增 | 闭环文档 |

## 4. 配置 / 接口 / 数据变更

### 4.1 配置变更

- 是否有: 否
- 详情: 无

### 4.2 接口变更

- 是否有: 否
- 详情: 无

### 4.3 数据变更

- 是否有: 否
- 详情: 无

## 5. 风险与回滚

### 5.1 是否需要回滚预案

- 是，文档规则变更如造成执行歧义应可回滚。

### 5.2 回滚方式

- 回退 `AGENTS.md` 本次新增条目并保留变更记录。

## 6. 已知限制

- 本次仅更新文档规则，无法通过自动化手段验证后续所有代理都将严格遵守，仍需在后续任务中持续观察执行效果。

## 7. 交付说明

- 代码是否完成: 是，本次仅涉及文档改动且已完成
- 文档是否同步: 是
- 验证是否完成: 是，已完成文件存在性、文本检索和差异检查
