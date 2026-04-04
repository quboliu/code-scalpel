# 需求分析：Skills / Workflow / Analysis Templates 概念重构

- Task ID: 202604041000-skills-workflow-templates-refactor
- 任务级别: A 级
- 日期: 2026-04-04

## 需求背景

Agent 工作台中的"策略中心"混合了三种不同概念：Skill（原子技能）、Workflow（多步编排）、Card Deck（产出模板）。需要按业界标准拆分清楚。

## 目标

1. "策略中心" → "技能中心"：展示原子级 Skill
2. 新增"工作流中心"：展示可编排的多步 Workflow（strategy 模式 Card Deck）
3. Card Deck 从 Agent 工作台独立出来，作为"分析模板"与文档模板、图形模板并列
4. 清理 codeset agent 页面中的 Card Deck 引用

## 验收标准

1. Agent 工作台 Tab 从 [总览, 工具, 策略, 记忆, LLM] 变为 [总览, 工具, 技能, 工作流, 记忆, LLM]
2. 顶级导航新增"分析模板"
3. Codeset Agent 页面不再显示 Card Deck 区块
