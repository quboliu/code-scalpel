# 设计方案

## 方案

采用三层修复：

1. API 层新增项目语言规范化函数：
   - 支持的源码语言为 Go / Java / Python / C / C++ / Rust / TypeScript。
   - `polyglot`、`generation`、`system` 和未知值不作为项目主语言输出。
   - 如果有 fingerprint 语言分布，则以分布最高的源码语言作为展示主语言。

2. Worker 层修正增量路径：
   - `runAnalyzerForRun` 使用 `analyzerForJob()`，与 legacy 路径保持同一套 engine routing。

3. 数据修复：
   - 使用 seed-assets 源码目录推断 `seed-batch-*` 的真实主语言。
   - 只更新 `projects.language`，不篡改历史 `jobs.language=polyglot`，保留执行模式事实。

## 风险

- API 过滤未知语言后，极少数真正未知语言项目会返回空语言；这比展示 worker 标签更正确。
- 数据修复只针对本地污染的 `seed-batch-*` 与 `language=polyglot` 项目，范围可控。

## 验证

- `go test ./internal/bootstrap ./pkg/api/project ./pkg/worker`
- `go test ./...` 或构建至少覆盖核心包。
- DB 修复前后查询 `projects.language` 分布。
- HTTP 验证异常项目不再返回 `polyglot`。
