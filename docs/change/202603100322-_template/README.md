# 变更文档模板

> **适用版本**: AGENTS.md v2.0

## 目的

本目录提供符合 [AGENTS.md](../../AGENTS.md) 要求的一套标准变更文档模板。

适用场景：

- 新需求开发
- 缺陷修复
- 方案评审
- 高风险改动

## 任务分级与文档要求

| 级别 | 适用场景 | 必须产出 | 可跳过 |
| --- | --- | --- | --- |
| S 级 | typo/文档/配置微调、单文件 < 20 行 | 01 + 05（可简化） | 02、03、04 |
| A 级 | 功能开发、Bug 修复、重构 | 全部 5 份 | 无 |
| P 级 | 数据库/接口/权限/部署等高风险变更 | 全部 5 份 + 高风险附加 | 无 |

## 使用方式

1. 为本次任务创建目录：

```text
docs/change/<YYYYMMDDHHMM-task-slug>/
```

2. 将本目录中的模板文件复制到任务目录。

3. 按顺序填写并执行：

- `01-requirements.md` — 需求分析
- `02-current-state.md` — 现状分析
- `03-design.md` — 方案设计
- `04-verification.md` — 部署与验证
- `05-delivery.md` — 交付总结与闭环

## task-id 格式

必须使用 `YYYYMMDDHHMM-<task-slug>` 格式，日期精确到分钟。

示例：

- `202603230938-agents-md-optimization`
- `202603141554-change-dir-minute-prefix-rules`
- `202603201400-agent-phase3-review-strategies`

## 填写原则

- 先分析，再设计，再改代码
- 未验证的内容不要写成"已完成"
- 无法完成的步骤必须写明阻塞点、影响范围和替代方案
- 高风险改动必须补充风险、回滚和监控观察点
- S 级任务可简化文档，但至少产出需求分析和交付总结

## 目录结构

```text
docs/change/<task-id>/
├── 01-requirements.md      # 需求分析
├── 02-current-state.md     # 现状分析
├── 03-design.md            # 方案设计
├── 04-verification.md      # 部署与验证
└── 05-delivery.md          # 交付总结与闭环
```
