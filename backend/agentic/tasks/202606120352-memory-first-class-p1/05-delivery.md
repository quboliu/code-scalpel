# 交付总结：M4 记忆一等化 P1

已完成 M4「记忆一等化」P1 后端第一趟闭环。

## 变更说明

- 新增 `internal/models.Memory` 与 `pkg/memory.Store`：
  - PG `memories` 表模型：user/project scope、owner/project、kind、source、可空 embedding、meta、last_used/use_count、时间戳。
  - `embedding` 按 ADR 固定对齐 `vector(1024)`；PostgreSQL 启动期补 HNSW 向量索引与 legacy import key 唯一索引。
  - Store 支持写入、升格 confirmed、删除、Touch、List/ListAll、检索双路、异步 embedding 补写。
  - embedding provider 缺失、不可用、维度不是 1024、查询嵌入失败或未补写时，显式回退关键词检索。
- Agent memory 切换：
  - 删除 `GlobalMemoryStore` 和 `FileMemoryStore` JSON 写入实现。
  - 保留 agent `MemoryEntry` DTO，新增 `PGMemoryStore` adapter。
  - agent loop、HTTP memory API、Cody memory tools 全部改为 owner-scoped PG store。
  - `save_memory` / `recall_memory` 工具名不变；旧参数兼容；新增 `scope/project_id/kind/source`。
- Bootstrap 导入：
  - server 启动期导入 `.code-scalpel/memories/global/<userID>/*.json` 到 user scope。
  - 幂等键 `userID/文件名` 写入 `meta.import_key`；原文件保留不删。
  - 导入解析或断言失败会 fatal 退出，避免带病启动。
- 单测：
  - 新增 `pkg/memory/store_test.go` 与 `pkg/agent/tools/memory_tools_test.go`。

## 三高自查

| 项 | 落点 | 结论 |
| --- | --- | --- |
| 高并发写 | Store 写入为单行 insert；Touch 使用数据库原子 `use_count + 1`；legacy import 有 PG 部分唯一索引兜底 | 满足 P1 |
| 检索索引 | `(owner_id, scope)`、`project_id` 基础索引；PG HNSW `embedding vector_cosine_ops` 部分索引 | 满足 P1 |
| 降级路径 | provider nil/不可用/维度不等于 1024/embed 失败/无向量命中 → 关键词检索；confirmed 排序优先不依赖向量 | 满足 P1 |

## 验证结论

- `GOCACHE=/tmp/go-build-cache go build ./...` 通过。
- `GOCACHE=/tmp/go-build-cache go test ./...` 通过。
- 未运行 git / docker。

## 闭环结论

本趟交付已按 ADR 0022 §二-1 完成记忆一等化主体能力，P1 闭环。后续 P2/P3 可在此基础上接事件总线、流水线结论自动写项目记忆和前端 confirmed 升格交互。
