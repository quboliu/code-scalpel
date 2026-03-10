# 变更文档模板

## 目的

本目录提供符合 [AGENTS.md](/home/quboliu/WorkSpace/code-scalpel/AGENTS.md) 要求的一套标准变更文档模板。

适用场景：

- 新需求开发
- 缺陷修复
- 方案评审
- 高风险改动

## 使用方式

1. 为本次任务创建目录：

```text
docs/change/<task-id>/
```

2. 将本目录中的模板文件复制到任务目录。

3. 按顺序填写并执行：

- `01-requirements.md`
- `02-current-state.md`
- `03-design.md`
- `04-verification.md`
- `05-change-summary.md`
- `06-closure.md`

## task-id 建议

建议使用稳定、可检索的命名方式，例如：

- `fix-worker-metrics-endpoint`
- `feature-observability-dashboard`
- `refactor-graph-write-progress`
- `2026-03-10-worker-metrics-endpoint`

## 填写原则

- 先分析，再设计，再改代码
- 未验证的内容不要写成“已完成”
- 无法完成的步骤必须写明阻塞点、影响范围和替代方案
- 高风险改动必须补充风险、回滚和监控观察点

## 推荐目录结果

```text
docs/change/<task-id>/
├── 01-requirements.md
├── 02-current-state.md
├── 03-design.md
├── 04-verification.md
├── 05-change-summary.md
└── 06-closure.md
```
