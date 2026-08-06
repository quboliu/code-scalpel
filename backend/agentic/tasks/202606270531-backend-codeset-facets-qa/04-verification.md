# 验证记录

## 已执行

1. `go test ./pkg/api/graph -run 'TestAskQuestionUnifiedJSONPreservesEnglishDeltaSpaces'`
   - 初次执行失败，复现英文 delta 空格被 trim 后变成 `ZodErrorisa structured error`。
   - 修复后通过。

2. `go test ./pkg/graph/query/neo4jstore -run 'TestMapFileGraphResultPreservesFields'`
   - 初次执行编译失败，复现 file graph DTO 没有 `stable_id` 字段。
   - 增加字段和 adapter 映射后通过。

3. `go test ./pkg/api/project`
   - 通过。
   - 覆盖 `ProjectResponse` 新增字段 shape、列表 enrichment、过滤和排序。

4. `go test ./pkg/api/graph`
   - 通过。
   - 覆盖 QA 拼接、file-declarations stable id API shape、既有图谱 readmodel 行为。

5. `go test ./pkg/graph/query/neo4jstore`
   - 通过。
   - 覆盖 Neo4j file graph adapter 的 `stable_id` 传播。

6. `go test ./pkg/graph/neo4j`
   - 通过。
   - 覆盖 Neo4j client 包编译和既有单测。

7. `go test ./cmd/server`
   - 通过，无测试文件。
   - 验证 server AutoMigrate 列表改动可编译。

8. `go test -count=1 ./pkg/api/project ./pkg/api/graph ./pkg/graph/query/neo4jstore ./pkg/graph/neo4j ./cmd/server`
   - 通过。

## 症状级证据

- B2：新增测试直接模拟 unified QA runner 连续发送英文 delta：`"ZodError"`、`" is"`、`" a structured error"`。修复后 JSON QA 聚合答案为 `ZodError is a structured error`，保留词间空格。
- B1：file graph adapter 测试验证 `id` 仍为 Neo4j element id，新增 `stable_id` 为 analysis API 可用的 stable id；file-declarations handler 测试验证返回 stable id 声明。

## 未执行

- 未启动真实 Postgres/Neo4j 隔离栈；本切片核心行为通过现有单元/readmodel seam 验证。
- 未做前端联调；本任务约束为只改后端。
