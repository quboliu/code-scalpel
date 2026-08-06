# 03 方案设计

## 方案

新增轻量 deterministic discovery：从 plan goal、target draft title/markdown 提取关键词，与可访问项目的 name/description/language/source_url 匹配。输出候选项目：project、confidence、score、reason、evidence。

## API

`POST /doc-creation/plans/:id/discover-projects`

request：`limit?`、`include_public?`
response：candidates + updated plan。

## 数据落点

不新增表，结果写入 `plan_json.auto_project_discovery`。原因：自动发现是 plan 的派生建议，不需要独立生命周期；审计可由 plan_json + Stage 1 trace event 扩展。

## 安全

只查询 owner project 或 public project；不跨越现有 `project.List` 权限边界。
