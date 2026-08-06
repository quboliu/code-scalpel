# 02 现状分析

## 文档信息

- Task ID: 202606261341-hf-frontend-rebuild-design
- 需求标题: HF 新前端 v1 设计定稿
- 日期: 2026-06-26
- 负责人: Codex

## 1. 当前实现位置

- 后端产品语言：`CONTEXT.md`
- HF 设计契约：`docs/hf-design-system.md`
- HF 调研：`docs/hf-design-benchmark.md`
- 旧前端：`code-scalpel`
- 新前端空仓：`code-scalpel-new-fronted`
- HF clone：`code-scalpel-new-fronted/前端参考/hugging-face-clone`

## 2. 关键事实

- 旧前端 Codeset 顶层页含 Overview、Graph、Files、Space、Lexicon、QA、Agent、Profile。
- 旧 Graph 模块的二级页为 Visualization、Explorer、Catalog、Query、Insights。
- Visualization 实际由 map/cards 变体承载；v1 已明确延期。
- 后端 Market 当前只注册 `GET /market/assets`。
- 后端 Lexicon 路由存在：`GET /projects/:id/lexicon`。
- `/codesets/[id]/upload` 旧页面仅重定向到 Overview。
- `/workbench/code` 旧页面是占位。
- Worker 下载源码只从 S3 `source.zip` 拉取并解压；`git_url` 不构成当前可分析主链路。

## 3. 已识别问题

- 草案早期把“保留非地图图谱能力”表述得过宽，容易误解成仍有图谱可视化。
- Market 如果按完整社区模块呈现，会承诺当前 `/market` 命名空间不具备的完整 Fork / Reference 借用 workflow。
- 全局搜索没有统一 ranked 后端索引，只能做分区搜索或 fan-out 分组。
- 旧 `Tack` 和 `Studio` 词会污染新前端产品语言。

## 4. 上下游影响

- 新前端实现必须先建立 shared HF shell、资产列表模式、Codeset detail shell。
- 后端不需要为 v1 新增接口。
- 后续若要实现 Market 内完整 Fork/Reference 借用或统一搜索，需另立 ADR 和后端设计。
