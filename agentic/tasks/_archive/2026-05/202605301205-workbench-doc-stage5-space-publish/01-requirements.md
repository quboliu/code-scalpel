# 01 需求分析

## 背景

PRD 要求 Workbench Doc 的生成结果最终能沉淀到项目 Space。Stage 1-4 已完成草稿、proposal、revision、trace/evidence。下一步需要把草稿发布为项目 Space 文件，并保留来源链路。

## 目标

- 支持从 Workbench Doc draft 发布到指定项目 Space。
- 发布内容来自指定 revision；未指定时使用当前 revision。
- Space item 标记为 `source_kind = generated`。
- Space item metadata 保存来源 document、document revision、proposal、agent session。
- 支持目标 path 已存在时按 `overwrite` 控制是否覆盖。

## 非目标

- 不做 Space 发布 UI 的复杂路径选择器；本阶段先提供 API 与前端基础入口。
- 不做多项目同时发布。
- 不做权限共享策略深化；沿用 Space service 的项目写权限。

## 验收标准

- 后端测试覆盖发布请求构造和 provenance metadata。
- 后端测试覆盖无 publisher 时返回明确错误。
- API smoke 通过。
- 前端类型检查通过。
