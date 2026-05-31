# 01 需求分析

## 背景

Workbench Doc 当前需要用户手动选择 source projects。PRD 要求自动发现项目，但标准实现不应静默覆盖用户选择，而应给出候选、confidence、reason 和 evidence，让用户确认。

## 目标

- 新增 plan-level 项目自动发现 API。
- 复用用户可见项目列表（owner 或 public）。
- 根据 plan goal、当前 draft title/markdown、项目名称/描述/语言/source URL 做可解释评分。
- 推荐结果写入 `plan_json.auto_project_discovery`。
- 前端可触发发现并一键采用候选作为选中的 source projects。

## 非目标

- 本阶段不做 embedding/vector rerank。
- 本阶段不静默修改 `source_project_ids`。

## 验收标准

- `POST /doc-creation/plans/:id/discover-projects` 返回 candidates。
- private project 只在 owner 可见时出现，public project 可被 include。
- plan_json 记录 discovery 结果。
- 前端可显示候选并“采用推荐”。
