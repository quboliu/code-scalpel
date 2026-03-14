# 202603110938-workspace-api-first-verification-20260311 修改说明

## 改了什么

- 新增一组中文变更文档，记录 API-first 工作台主链路验证结果。
- 通过真实 API 完成模板创建、generation run、artifact/report、feedback、revision、lineage 的闭环验证。

## 为什么这么改

- 当前重点是验证知识生成工作台能力本身，而不是继续扩展平台 CLI。
- 直接使用 API 可以更准确地区分后端能力是否可用，以及各阶段返回的数据是否完整。

## 改动了哪些文件

- `docs/change/202603110938-workspace-api-first-verification-20260311/01-requirements.md`
- `docs/change/202603110938-workspace-api-first-verification-20260311/02-current-state.md`
- `docs/change/202603110938-workspace-api-first-verification-20260311/03-design.md`
- `docs/change/202603110938-workspace-api-first-verification-20260311/04-verification.md`
- `docs/change/202603110938-workspace-api-first-verification-20260311/05-change-summary.md`
- `docs/change/202603110938-workspace-api-first-verification-20260311/06-closure.md`

## 是否有配置变更/接口变更/数据变更

- 配置变更：无
- 接口变更：无
- 数据变更：有，新增本地模板、模板版本、generation run、artifact、feedback、revision run 等验证数据

## 是否需要回滚预案

- 不涉及代码回滚
- 如需清理验证数据，可删除相关模板、generation runs 与 artifacts，或重新执行全量环境重置

## 已知限制

- 本次未新增自动化测试脚本
- 本次未验证浏览器内 Studio 的页面交互，仅验证 API 与运行态链路
- 生成内容是否“足够好”仍依赖模型输出质量，本次重点验证的是链路可用性与可追溯性
