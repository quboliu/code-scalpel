# 方案设计

## 候选方案

### 方案 A：保留 constructor 兼容参数，内部继续不使用

维持 `NewService(db, neo4jClient, cfg, ...)`，仅在文档中说明 Neo4j client 已废弃。

优点：

- 调用点不用改。

缺点：

- interface 继续撒谎，调用方仍要知道一个无行为价值的依赖。
- 后续维护者可能误以为 Graph module 仍能直接查 Neo4j，削弱 readmodel seam 的清晰度。
- 测试仍保留大量无意义 `nil` 参数。

### 方案 B：删除 constructor 中的 Neo4j 参数与字段

把 `NewService` 改成 `NewService(db *gorm.DB, cfg config.GraphConfig, genCfg ...config.GenerationConfig)`，删除 `Service.neo4jClient` 字段，并同步更新所有调用点。

优点：

- Graph module interface 更深，只暴露真实依赖。
- composition root 的 readmodel adapter 注入成为唯一读图入口。
- 编译器可证明 Graph module 不再持有 Neo4j client。

缺点：

- 调用点较多，需要机械更新测试。

## 最终方案

采用方案 B。

## 实施切片

1. 修改 `pkg/api/graph/service.go`：
   - 删除 `Service.neo4jClient` 字段。
   - 删除 `NewService` 的 `neo4jClient *neo4j.Client` 参数。
   - 删除 constructor 中 `neo4jClient` 字段赋值。
2. 修改 API router 与 worker：
   - `graph.NewService(r.db, r.cfg.Graph, r.cfg.Generation)`。
   - `graphapi.NewService(db, cfg.Graph)`。
3. 机械更新 `pkg/api/graph` 测试调用点，删除无意义 `nil` 参数。
4. 运行格式化、构建与相关测试。

## 接口与数据结构变更

- Go 内部 constructor interface 变更：`graph.NewService` 删除 Neo4j 参数。
- 无 HTTP route 变更。
- 无数据库结构变更。
- 无配置项变更。

## 兼容性

- 这是开发期内部 Go interface 收口，不需要对外兼容层。
- 编译失败会暴露所有遗漏调用点。

## 回滚方案

如发现隐藏运行时依赖，可恢复 `Service.neo4jClient` 字段、`NewService` 参数与调用点传参。但预期 `rg` 和编译会提前发现此类依赖。

## 验证方案

- `rg -n "neo4jClient" pkg/api/graph`
- `rg -n "NewService\\([^\\n]*nil, config.GraphConfig" pkg/api/graph`
- `go test -count=1 ./pkg/api/graph`
- `go test -count=1 ./pkg/api/... ./pkg/worker ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build ./cmd/worker ./cmd/server`
