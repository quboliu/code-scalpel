# 验证记录：M4 记忆一等化 P1

## 计划命令

```bash
GOCACHE=/tmp/go-build-cache go build ./...
GOCACHE=/tmp/go-build-cache go test ./...
```

## 症状级验收

- 写入一条 user scope 记忆后，关键词检索命中。
- 写入一条 project scope 记忆后，按 project_id 检索命中。
- confirmed 与 auto 同时命中时，confirmed 排在前面。
- provider 缺失时关键词回退可用。
- provider 可用时优先按向量相似度排序。
- JSON 导入重复执行不新增重复行；导入计数断言失败会返回错误。

## 实际结果

已执行并通过：

```bash
GOCACHE=/tmp/go-build-cache go build ./...
GOCACHE=/tmp/go-build-cache go test ./...
```

补充窄测：

```bash
GOCACHE=/tmp/go-build-cache go test ./pkg/memory ./pkg/agent/tools -run 'Test(Store|Import|MemoryTools)'
GOCACHE=/tmp/go-build-cache go test ./pkg/agent ./pkg/api/agent ./pkg/api/cody ./pkg/api -run 'TestCodyHead|TestMemory|^$'
```

首次窄测失败过一次，原因是 sqlite 不支持生产模型上的 `default:gen_random_uuid()`；已改为测试内最小 DDL 建 `memories` 表，生产 PostgreSQL 模型未退化。重跑通过。

## 覆盖项

- `pkg/memory`：
  - provider 缺失时关键词回退命中。
  - vector 可用时按向量相似度排序。
  - `confirmed` 对 `auto` 永远排序优先，包括 vector 路径。
  - `Promote` 升格 confirmed。
  - `Delete` 删除。
  - legacy JSON 导入幂等；坏 JSON fail-closed。
- `pkg/agent/tools`：
  - `save_memory` / `recall_memory` 旧参数 `type/tags/query/limit` 兼容。
  - 新参数 `scope=project` + `project_id` 可保存和召回项目级记忆。

## 未执行项

- 未运行 git / docker，符合用户硬性要求。
- 未启动真实 PostgreSQL 服务；pgvector HNSW 索引与 `vector(1024)` 对齐逻辑通过编译和启动代码路径审查，真实数据库迁移需在 staging 启动时观察。
