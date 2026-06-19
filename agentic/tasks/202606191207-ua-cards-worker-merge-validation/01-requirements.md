# 01 需求分析

## 文档信息

- Task ID: 202606191207-ua-cards-worker-merge-validation
- 需求标题: Cards 并行切片合并验证
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: Cards 视图全量对标 Understand Anything

## 1. 需求背景

本轮 Cards 视图 UA 对标并行完成两个 worker 切片：Project Overview 真实项目元信息接入，以及 Cards UA live 冒烟脚本。需要在主分支合入后做统一验证、部署和闭环记录。

## 2. 目标与非目标

### 2.1 目标

- 合并 `feat/ua-cards-live-smoke-gate` 与 `feat/ua-cards-overview-meta-polish`。
- 运行脚本静态校验、dry-run、Cards focused tests 与前端构建。
- 部署到 3000 后执行真实 live smoke。

### 2.2 非目标

- 不在本任务中新增额外 Cards UI 功能。
- 不调整 worker 已完成的设计决策，除非验证发现问题。

## 3. 用户故事

1. 作为维护者，我希望并行切片合并后有统一验证，以便确认 main 分支可部署。
2. 作为用户，我希望 3000 始终运行最新 Cards 视图，以便能直接验收对标进展。

## 4. 输入与输出

- 输入: 两个 worker 分支 commit。
- 输出: main 分支合并结果、测试构建结果、3000 部署和 live smoke 结果。

## 5. 影响范围

- Cards Project Overview
- Cards graph model
- UA live smoke 脚本
- 任务文档

## 6. 约束条件

- 不碰已有无关脏文件。
- worker worktree 合并后需清理。
- live smoke 不输出敏感凭证。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| worker 切片与主线新改动冲突 | main 不可合入 | 低 | 先 rebase 再 fast-forward |
| smoke 脚本 live 环境依赖不全 | 验证失败 | 中 | 先做 `--check/help/dry-run`，再部署后跑 live |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 合并 | 两个 worker commit 均进入 main | 1 |
| AC-2 | 本地验证 | focused tests 与 build 通过 | 1 |
| AC-3 | 部署验证 | 3000 部署成功，live smoke 通过或有明确失败证据 | 2 |

## 9. 结论

- 是否进入现状分析: 是
- 需确认事项: 无
- 是否存在阻塞: 否
