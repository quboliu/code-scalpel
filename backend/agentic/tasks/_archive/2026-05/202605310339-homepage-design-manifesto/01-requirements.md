# 01 需求分析

## 文档信息

- Task ID: 202605310339-homepage-design-manifesto
- 需求标题: 首页新增「The Problem → The Fix」设计宣言版块
- 日期: 2026-05-31
- 负责人: Claude Code
- 级别: S（首页 UI 文案版块，单页 + i18n）

## 1. 需求背景

首页 hero 已重塑为「大金标 + 品牌描述语 + 能力胶囊」，但缺少阐述产品**核心主张**的内容。
用户希望在首页合适位置，以美观协调的方式呈现一段设计哲学短文（借鉴 Matt Pocock 的论述）：

> The Problem: Most apps built with agents are complex and hard to change. Because agents can radically
> speed up coding, they also accelerate software entropy. Codebases get more complex at an unprecedented rate.
> The Fix: a radical new approach to AI-powered development — caring about the design of the code.

## 2. 目标与非目标

### 2.1 目标

- 在 hero 与「模块入口」之间新增一段「问题 → 解法」宣言版块
- 整体美观、与现有蓝/青/琥珀配色协调
- 中英文双语，走现有 i18n 机制（按 locale 切换）

### 2.2 非目标

- 不改动 hero、模块卡、预览卡等既有版块
- 不引入新字体或新依赖

## 3. 用户故事（User Stories）

1. 作为首页访客，我希望一眼读到产品要解决的核心问题（Agent 加速软件熵增），以便快速理解 Code Scalpel 的价值定位。
2. 作为中文用户，我希望该版块以中文呈现，以便无障碍阅读。
3. 作为英文用户，我希望切换语言后该版块同步为英文，以便保持一致体验。

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 版块呈现 | 首页 hero 与模块入口之间出现「问题/解法」双卡 + 居中 eyebrow | US-1 |
| AC-2 | 视觉协调 | 复用站点既有配色（rose/teal），无突兀色块；浏览器截图确认 | US-1 |
| AC-3 | 双语 | zh/en 两套 key 均落地，locale 切换生效 | US-2, US-3 |
| AC-4 | 不回归 | tsc 通过；既有版块不受影响 | — |

## 9. 结论

- 是否进入实施: 是（S 级，直接实施 + 截图验证）
- 阻塞: 无
