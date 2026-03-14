# 202603110902-agents-md-rules-update-20260311 修改说明

## 改了什么

- 为 `AGENTS.md` 补充 Git 提交与推送规则
- 为 `AGENTS.md` 补充统一的 commit message 格式规范
- 为 `AGENTS.md` 补充“所有落盘文档必须为中文”的强制要求
- 新增本次任务的完整中文变更文档

## 为什么这么改

- 统一代理的提交时机与提交历史格式
- 避免在脏工作区中无序提交或遗漏推送
- 保证仓库内过程文档语言一致

## 改动了哪些文件

- `AGENTS.md`
- `docs/change/202603110902-agents-md-rules-update-20260311/01-requirements.md`
- `docs/change/202603110902-agents-md-rules-update-20260311/02-current-state.md`
- `docs/change/202603110902-agents-md-rules-update-20260311/03-design.md`
- `docs/change/202603110902-agents-md-rules-update-20260311/04-verification.md`
- `docs/change/202603110902-agents-md-rules-update-20260311/05-change-summary.md`
- `docs/change/202603110902-agents-md-rules-update-20260311/06-closure.md`

## 是否有配置变更/接口变更/数据变更

- 配置变更：无
- 接口变更：无
- 数据变更：无

## 是否需要回滚预案

- 需要
- 回滚方式为移除 `AGENTS.md` 中本次新增规则

## 已知限制

- 本次仅定义规则，不处理当前工作区已有的其他未提交改动
- 是否立即执行 Git 提交，仍需结合任务边界与工作区状态判断
