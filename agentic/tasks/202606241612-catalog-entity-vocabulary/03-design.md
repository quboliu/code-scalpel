# 方案设计

## 候选方案

### 方案 A：保留 `neo4j.IsValidEntityType`

- 优点：改动最小。
- 缺点：API 继续依赖 Neo4j adapter，领域词汇仍挂在存储实现上。
- 结论：不采用。

### 方案 B：把校验放进 `pkg/graph/query`

- 优点：API 和 query seam 都能访问。
- 缺点：`pkg/graph/neo4j` 为了执行自身查询安全校验要依赖 readmodel seam package，语义上会让 persistence adapter 反向依赖 query seam。
- 结论：不采用。

### 方案 C：新增 `pkg/graph/vocabulary`

- 优点：存储中立，表达 canonical graph vocabulary；API 与 Neo4j adapter 都可依赖；不改变 `query.CatalogReader` interface。
- 缺点：新增一个小 Module，需要测试约束它不是随意堆放工具函数的目录。
- 结论：采用。

## 最终方案

新增 `pkg/graph/vocabulary`：

- `IsCatalogEntityLabel(label string) bool`
  - 判断 label 是否属于 Catalog 查询允许集合。
- `CatalogEntityLabels() []string`
  - 返回排序后的副本，方便测试和未来 UI/文档消费，不暴露可变 map。

然后：

- `pkg/api/graph/service.go` 改用 `vocabulary.IsCatalogEntityLabel`，移除 Neo4j import。
- `pkg/graph/neo4j/client.go` 删除本地 `validEntityTypes` 与 `IsValidEntityType`，改用同一个 vocabulary 函数。
- 新增 vocabulary 测试，覆盖合法集合、非法集合、排序和副本安全。
- 补 API service 测试，确认非法 entity type 在 API 层被拒绝。

## 实施切片

1. 文档切片：补齐本任务的需求、现状、设计和命令记录。
2. Vocabulary 切片：新增 `pkg/graph/vocabulary` Module 和测试。
3. 调用点替换：替换 API service 与 Neo4j client 的校验调用。
4. 回归切片：运行目标包测试、相关包测试、server build 和 diff 检查。
5. Git 闭环：提交并推送当前切片。

## 接口和数据结构变更

- 新增 Go package：`pkg/graph/vocabulary`
- 新增函数：
  - `IsCatalogEntityLabel(label string) bool`
  - `CatalogEntityLabels() []string`
- 删除导出函数：
  - `pkg/graph/neo4j.IsValidEntityType`

`rg` 检查显示 `IsValidEntityType` 只在 API graph 和 Neo4j client 内使用，因此删除不会影响其他调用方。

## 兼容性

- 外部 HTTP 行为不变。
- 错误文案保持 `unsupported entity type: <value>`。
- 合法 label 集合保持不变。
- Neo4j label 拼接前仍 fail-closed。

## 回滚方案

如回归失败，可恢复 `pkg/graph/neo4j/client.go` 中的本地 allow-list 和 `IsValidEntityType`，并让 API service 重新 import Neo4j 包。因为本切片不改数据结构和存储内容，回滚仅涉及代码。

## 验证方案

- `gofmt` 格式化改动文件。
- `go test -count=1 ./pkg/graph/vocabulary ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- `rg` 检查旧 `IsValidEntityType` 和 API -> Neo4j import 不再存在。
