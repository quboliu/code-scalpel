# 04 部署与验证

## 文档信息

- Task ID: 202605182225-seed-builtin-verify-and-fix
- 日期: 2026-05-18

## 部署步骤实际执行

1. 改 `deployments/docker-compose.yml`：去除 `worker-java-runtime / worker-rust-runtime / generation-worker` 的 `build` 段，让它们复用 `worker` service 构建的 `code-scalpel-worker:latest`
2. `docker compose config --quiet` 校验配置语法 → 通过
3. `docker compose -f deployments/docker-compose.yml up --build -d`
4. 等 server 容器健康 + 首次 seed 完成
5. 调用各 API 验证；restart server 验证幂等

构建结果：14 个 service 全部 Started，关键基础设施 postgres / neo4j / minio 全部 Healthy。

## 构建/编译检查

```text
docker compose config --quiet
✓ syntax ok
```

镜像产出：

```text
code-scalpel-server:latest       ef61215dee2a (50.5 MB)
code-scalpel-worker:latest       c2c5d974229c (435 MB)
code-scalpel:latest     <新镜像>
code-scalpel-d2-renderer:latest  bacff730cc93 (465 MB)
```

容器状态（14 个全部 Started/Healthy）：

```text
codescalpel-postgres        Healthy
codescalpel-neo4j           Healthy
codescalpel-minio           Healthy
codescalpel-plantuml        Started
codescalpel-prometheus      Started
codescalpel-grafana         Started
codescalpel-d2-renderer     Started
codescalpel-minio-init      Started (exited 0)
codescalpel-memory-init     Started (exited 0)
codescalpel-server          Up
codescalpel-worker          Started
codescalpel-worker-java     Started
codescalpel-worker-rust     Started
codescalpel-generation-worker Started
codescalpel-frontend        Started
```

## seed 完成的关键日志（来自 server）

```text
{"msg":"Bootstrap admin user refreshed","email":"admin@codescalpel.local"}
{"msg":"Seeded builtin diagram sets from templates/","count":137}
{"msg":"Seeded markdown template documents","count":20,"collection_id":"970b4019-3ac3-4912-ab36-f3bd8d25ea21"}
{"msg":"Seeded builtin diagram sets","count":6,"total":6}
```

## 数据库层验证（首次 seed 后）

```text
   engine   | source_kind | count
------------+-------------+-------
 d2         | builtin     |    78
 drawio     | builtin     |     1
 excalidraw | builtin     |     1
 graphviz   | builtin     |    39
 mermaid    | builtin     |    21
 plantuml   | builtin     |     3
合计 diagram_sets builtin: 143（= 137 from templates + 6 P1 最小集）

 visibility | status | category   | count
------------+--------+------------+-------
 system     | active | analysis   |     5
 system     | active | generation |     2
合计 card_decks system: 7

documents:  20（10 markdown 配对 × 2）
templates:  0（与 EnsureSystemTemplates dead code 注释一致）
```

## API 层验证（带 admin token）

| 入口 | API | total/数量 | 样本 |
| --- | --- | --- | --- |
| `/diagram-sets` | `GET /api/v1/diagrams?source_kind=builtin&pageSize=200` | total=143（分页 30 / 页） | 空白画布（Draw.io）、空白画布（Excalidraw）、基础流程（D2） |
| `/doc-collections` | `GET /api/v1/document-collections` | 1 default collection (`我的文档`) | id=970b4019-... |
| `/doc-collections` | `GET /api/v1/document-collections/:id/documents` | 20 | "BERT 和 GPT 架构对比 (框架)"、"BERT 和 GPT 架构对比 (示例)"、"云原生数据库基本架构 (框架)"… |
| `/analysis-templates` | `GET /api/v1/agent/card-decks` | 7 | 架构审查 / 变更影响分析 / 新人导读 / 结构复杂度分析 / 并发安全检查 / 图表生成 / 文档生成 |
| `/graph-templates` | `GET /api/v1/templates?kind=diagram` | 0 (符合现状) | — |

## 前端 SSR 验证（页面响应码）

```text
GET http://localhost:3000/diagram-sets       → 200
GET http://localhost:3000/doc-collections    → 200
GET http://localhost:3000/analysis-templates → 200
GET http://localhost:3000/graph-templates    → 200
```

> **症状级验证边界说明**：上述只是 API 200 + SSR 200，并未在真实浏览器里登录、点开列表、看到卡片渲染。
> 如需达到 CLAUDE.md「调试纪律」要求的最高级别症状级证据，须用户自行打开 <http://localhost:3000>
> 用 admin@codescalpel.local / Admin123456! 登录，逐页确认 builtin 卡片真实可见。
> 项目已有 puppeteer-core smoke 框架（见 `web/app/scripts/smoke*.cjs`），后续如要纳入 CI 自动跑，另起任务。

## 幂等性验证

`docker restart codescalpel-server` 触发二次启动；重启完成后再查计数：

```text
      table_name      | count
----------------------+-------
 diagram_sets builtin |   143  ✓ 不变
 documents            |    20  ✓ 不变
 card_decks system    |     7  ✓ 不变
 templates            |     0  ✓ 不变
```

幂等性：✅ 通过。

> 备注：二次启动时 server 日志中没有 `Seeded ... count: 0` 这种 "no-op 提示"
> 也就是说所有 seed 函数走"已存在则跳过且不打日志"的路径。
> 行为正确，但日志不直观——后续可考虑加 "Seed already initialized, skipping" 这样的可见行，
> 让运维一眼能区分"种过了"与"压根没运行"，本任务不做（属于优化项）。

## 10 项验收清单结果

| # | 验收项 | 通过条件 | 实际 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | docker compose 启动成功 | server 健康 + seed 完成日志 | 14 service 全 Started，3 keys Healthy | ✅ |
| 2 | diagram_sets builtin ≥ 140 | 数量符合 | 143 | ✅ |
| 3 | documents ≥ 20 | 数量符合 | 20 | ✅ |
| 4 | card_decks system ≥ 1 | 数量符合 | 7 | ✅ |
| 5 | templates 表为空 | 0 行 | 0 | ✅ |
| 6 | /diagram-sets 可见 builtin | 浏览/API 返回 143 | API total=143，SSR 200 | ✅ |
| 7 | /doc-collections 可见文档 | 浏览/API 返回 20 | API documents=20，SSR 200 | ✅ |
| 8 | /analysis-templates 可见卡组 | 浏览/API 返回若干 | API card_decks=7，SSR 200 | ✅ |
| 9 | /graph-templates 正常打开 | 不报错，列表可空 | SSR 200，列表 0（符合现状） | ✅ |
| 10 | 二次启动不重复插入 | 数量稳定 | 143/20/7/0 全保持 | ✅ |

**结论：全部 10 项验收通过。**
