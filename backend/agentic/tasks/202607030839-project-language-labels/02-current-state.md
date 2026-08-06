# 现状分析

## 观测

- `projects` 表当前语言分布：`polyglot=36`，其它语言正常存在。
- 其中 33 个为 `seed-batch-*`，owner 为 `admin@codescalpel.local`。
- 这些项目均有成功的 `jobs.language=polyglot` code analysis job。
- 这些项目在 `project_file_fingerprints` 中没有记录，导致 API `languages={}`。

## 代码路径

- 正式 seed-assets 路径在 `internal/bootstrap/seed_assets.go` 会从源码目录推断单一主语言，不会主动返回 `polyglot`。
- 项目 API 在 `pkg/api/project/dto.go` 直接输出 `models.Project.Language`。
- 项目筛选在 `pkg/api/project/service.go` 直接用 `models.Project.Language` 当主语言。
- 增量分析路径 `runAnalyzerForRun` 直接使用 `w.analyzer`，没有复用 `analyzerForJob` 的 engine routing。

## 根因

临时批量验证导入把 worker 队列语言 `polyglot` 写入了 `projects.language`。字段语义没有防线，API 又直接透传，因此运行时标签泄漏为产品层语言标签。
