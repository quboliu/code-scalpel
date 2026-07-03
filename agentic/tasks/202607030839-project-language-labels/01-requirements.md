# 需求分析

## 背景

新增 seed 验证仓库在项目列表中全部显示为 `polyglot`，用户指出这不合理。数据库复现显示 `projects.language=polyglot`，且对应 `project_file_fingerprints` 为空。

## 目标

- 明确 `projects.language` 表示项目主源码语言，不表示 worker 执行模式。
- 防止 `polyglot`、`generation`、`system` 等运行时标签通过项目 API 展示为源码语言。
- 修复本地已有 `seed-batch-*` 污染数据，让页面能显示真实主语言图标。
- 为 seed 语言推断和 worker 路由补回归测试。

## 非目标

- 不重做多语言 analyzer 架构。
- 不修改 v1/v2 前端来隐藏后端错误。
- 不删除已有调试项目和分析产物。

## 验收

- `GET /api/v1/projects` 不再返回 `language=polyglot` 给这批 seed 项目。
- 代码测试覆盖 `polyglot` 运行标签不会作为项目语言展示。
- 增量 worker 路由与 legacy 路径一致。
