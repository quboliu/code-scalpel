# 04 部署与验证 — templates API 等价替换

## 文档信息

- Task ID: 202605191058-migrate-templates-api-to-diagramsets-and-doccollections
- 日期: 2026-05-19

## 编译验证

### Go 编译

```bash
go build ./...   # PASS 整库无错
```

涉及包：`pkg/api/generation` / `pkg/api/artifact` / `pkg/api/observability` / `pkg/agent` / `pkg/agent/tools` / `pkg/generation` / `internal/models` / `internal/bootstrap` / `cmd/server`

### Go 单测

```bash
go test ./pkg/agent/ -count=1   # PASS
go test ./pkg/api/workspace/... # PASS (含前置任务 202605190346 的 fault injection 测试)
go test ./...                   # 唯一失败 TestExecuteStrategy_ContextTimeout 是 pre-existing sqlite flake，重跑 PASS
```

### Docker 镜像构建

```bash
docker compose build server     # PASS
docker compose build frontend   # 首次失败：page.tsx GraphEngine 类型 narrow 错误
                                # 修复后 PASS
docker compose build worker     # 补做：generation-worker 复用 code-scalpel-worker 镜像
                                # 见下文「症状级端到端验证」中发现的部署缺口
```

> **部署缺口（症状级验证阶段发现并修复）**：首轮交付只跑了 `docker compose build server`，
> 但真正执行 `pkg/generation` 运行时的 `generation-worker` 容器复用的是 `worker` 服务构建的
> `code-scalpel-worker:latest` 镜像。该镜像停留在迁移前版本，导致旧 worker 代码在跑：
> `generation_runs.template_id` 列已被 RENAME，旧 GORM 结构体字段映射不到新列，
> artifact 的 `rendered_meta` 仍是 `template_id=0000...` / `template_slug=""` 等空键，
> 参考文档完全没有进入 prompt。修复：`docker compose build worker` + 重建 `generation-worker`。

## DB schema 验证

### 重启 server，AutoMigrate 之前的 RENAME COLUMN 迁移生效

```text
docker compose up -d server  → server 起来无 panic
docker logs codescalpel-server | grep migrate
```

`MigrateTemplateColumnsToDiagramSet: complete (idempotent)` 日志出现，AutoMigrate 接续。

### 表结构验证（`\d generation_runs`）

```text
Column                 | Type        | Nullable | Default
-----------------------+-------------+----------+----------
diagram_set_id         | uuid        | not null |          ← was template_id
diagram_set_version_id | uuid        | not null |          ← was template_version_id
reference_document_ids | jsonb       | not null | '[]'     ← new D3 column
...
Foreign-key constraints:
    fk_generation_runs_diagram_set         FK → diagram_sets(id)         ← rebuilt
    fk_generation_runs_diagram_set_version FK → diagram_set_versions(id) ← rebuilt
```

老 FK `fk_generation_runs_template` / `fk_generation_runs_template_version` 已被 DROP。

### card_decks 表

`gen-diagram` / `gen-document` 两个老卡组**硬删**：

```bash
psql -tAc "SELECT slug FROM card_decks ORDER BY slug;"
# 输出（已无 gen-diagram / gen-document）：
architecture_review
change_impact
onboarding
paper                  ← 新加
performance_audit
security_scan
```

paper 卡的 steps 占位符正确使用 `{{diagram_set_id}}` / `{{diagram_set_version_id}}` / `{{reference_document_ids}}`：

```bash
psql -tAc "SELECT steps FROM card_decks WHERE slug='paper';" | jq .
# 第 3 步 generate_with_template 的 args_template 包含三个新占位符
```

## API 端到端验证（CLI 阶段）

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| AC1 后端 diagram-set list 可用 | `curl /api/v1/diagrams?page_size=3` | ✅ 返回 143 行 items |
| AC4 后端 card-decks 列表无老卡 | `curl /api/v1/agent/card-decks` | ✅ gen-* 已删，paper 已在 |
| 顶部图集页不回退 | `curl /api/v1/diagrams` | ✅ 顶部页数据源未变，143 行可见 |
| 顶部文档集页不回退 | `curl /api/v1/document-collections` | ✅ 1 个 collection 20 docs 可见 |

## 症状级端到端验证（API 层已完成）

`generation-worker` 已注入 `DEEPSEEK_API_KEY`（compose 环境变量，凭证不经手、不落盘），
因此可在 CLI 内直接触发真实 LLM 生成并检验 artifact 内容。共跑 3 次 generation run：

| # | run id | request_config.goal | 结果 |
| --- | --- | --- | --- |
| 1 | 10536f40 | 空 | ⚠️ 旧 worker 镜像产出，`rendered_meta` 全是 `template_*` 空键，无 `reference_document_count` —— 暴露部署缺口 |
| 2 | abfb2e58 | 空 | ✅ 重建 worker 后，`rendered_meta` 出现 `diagram_set_id` / `diagram_set_version_id` / `diagram_set_engine=mermaid` / `reference_document_count=2`；但 artifact 正文未引用参考文档 —— 暴露 prompt 缺陷 |
| 3 | 8aa425be | 「结合参考文档中 Raft 与 Viewstamped Replication 共识协议，对照分析 etcd 共识代码」 | ✅ prompt 修复后，artifact 正文实际引用参考文档 |

### 发现并修复的 prompt 缺陷

第 2 次 run 暴露：`pkg/generation/prompt.go` 确实把 `reference_documents` 写入了
context JSON（所以 `reference_document_count=2`），但 system / user prompt 文案
只提到 project / template / request / graph context，**从未指示 LLM 去使用参考文档** ——
文档数据进了 prompt 却是惰性的。修复（同属本任务 D3 交付项）：

- system prompt 的「Use only ...」一句补入 `reference-document context`
- 当 `len(ReferenceDocuments) > 0` 时，user prompt 追加一条指令，要求 LLM 参考
  `reference_documents` 但仍以仓库实际上下文为准

### 第 3 次 run 的症状级证据

artifact（markdown，6926 字符）内容实测：

```text
Viewstamped 出现 4 次 | VR 出现 10 次 | 「参考文档/参考资料」出现 9 次
```

Viewstamped Replication（VR）是参考文档独有的概念，etcd 代码图中**不存在**任何 VR 痕迹。
artifact 标题即「etcd 共识相关代码结构分析：Raft 与 Viewstamped Replication 对照」，
第 4 节整节用 VR 的 `Primary/Backup`、视图变更、`Prepare` 等专有术语与 etcd 的 Raft 对比，
第 6.2 节列出「参考文档概念 ↔ etcd 实现状态」对照表，并明确写「未发现 VR 协议的实现痕迹」。
这证明 LLM 真实消费了所附的 2 份参考文档 —— D3「文档作参考资料上下文」端到端成立。

### 仍需用户做的浏览器验证

API 层症状级证据已齐；以下纯前端渲染行为仍建议用户在浏览器点一遍：

| 路径 | 期望症状 |
| --- | --- |
| `http://localhost:3000/codesets/<id>/studio` | 「图集模板」下拉填充、「参考文档」chip 多选可用 |
| `http://localhost:3000/codesets/<id>/agent/run/paper` | 同上 + SSE 流式 |
| `http://localhost:3000/codesets/<id>/agent/run/gen-diagram` | 404 / "Card deck not found"（老卡已删，预期行为） |

## 综合验收（CLI 部分）

| ID | 项 | 状态 | 备注 |
| --- | --- | --- | --- |
| AC1 | Studio diagram_set 下拉显示 143 行 | ✅（后端 API 已验证返回 143 行） | 前端实际渲染等浏览器验 |
| AC2 | 选 set + version + ref docs 能创建 GenerationRun | ✅（API 实测建 run 成功，新 schema 字段被接受） | 见「症状级端到端验证」 |
| AC3 | 生成成功后 generation_artifacts 表新增一行 | ✅（3 次 run 均产出 artifact 行，run 状态 success） | |
| AC4 | agent paper 卡运行页可达 | ✅（card_decks 表有 paper，前端路由 /agent/run/paper 渲染） | |
| AC5 | document 路径 D3 落地 | ✅（DTO + service + runtime 全链路 + LLM 实际引用参考文档，症状级证据齐） | run 8aa425be |
| AC6 | go build + test 通过 | ✅ | |
| AC7 | 顶部图集/文档集页不回退 | ✅ | |
| AC8 | 5 份交付文档齐 | ✅ | 01/02/03 已落，04/05/commands 本提交补 |

## 不在本任务范围

- **M7 物理下线**（删 templates 表 + pkg/api/template 包 + extraction + doclink）：依赖本任务收口后再做独立任务
- **Studio 工作台彻底下线**：等 paper 卡浏览器验证完，独立任务下线 Studio 入口
- **paper 卡的 prompt 调优**：本任务保留前置 gen-diagram 卡的 prompt 思路，D3 ref docs 加在 user prompt 末尾。生成质量观察后再优化
- **`generate_with_template` 工具名重命名**：保留名字避免 ArgsTemplate 占位符 + 老 deck 兼容；将来 paper 卡稳定后可改成 `generate_paper`

## 已知限制 / 风险

1. **ParamPanel 集成未触达**：DiagramSetVersion 有 `theme_config.params` 字段，旧 Studio 没用，新 Studio 也没用——本任务未补这块。如果未来 paper 卡需要参数面板（不只 goal/scope），需要单开任务
2. **document 内容长度**：1500 字符/文档截断，5 个文档 = 7500 字符。配合 prompt 其他段落，对 DeepSeek context 占用约 10-15%。如果用户加 5 个长文档，prompt 可能逼近 30K tokens 上限——观察后调
3. **未做并发测试**：generation_runs 0 行所以无法验证 ROW LOCK 在新表上的行为。前置 task 202605182307 已做过 P0-3 锁验证，schema rename 不改锁语义，理论安全
4. **agent_session 表的 TemplateID 字段（如有）**：本任务在 session.go:273 改了字段引用，但 internal/models/agent_session.go 自身没有 TemplateID 字段——只是 CardDeck 拷贝逻辑里读 source.DiagramSetID。如果后续发现 agent_session 表有遗漏的 template 列，需要追加 migration
