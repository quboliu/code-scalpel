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
```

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

## 浏览器症状级验证（未在 CLI 内完成，等用户实际操作）

下列 URL 已可达；后端 + 前端镜像都已重建并 up-d 起来：

| 路径 | 期望症状 |
| --- | --- |
| `http://localhost:3000/diagram-sets` | 列表 143 行图集，无回退 |
| `http://localhost:3000/doc-collections` | 列表 1 collection / 20 文档，无回退 |
| `http://localhost:3000/codesets/<id>/studio` | 左栏「图集模板」下拉填充 143 行；下面「参考文档」chip 区 + 添加下拉填充 20 行；填 goal 提交可生成（依赖 DeepSeek 凭证） |
| `http://localhost:3000/codesets/<id>/agent/run/paper` | 同上但 SSE 流式 |
| `http://localhost:3000/codesets/<id>/agent/run/gen-diagram` | 404 / "Card deck not found"（老卡已删，预期行为） |

### 为什么 CLI 内做不到完整生成验证

- LLM 生成需要 DeepSeek API key（用户专属凭证，按 memory 纪律不 echo / 不落盘）
- 生成 worker 是异步队列，需要数十秒 + LLM 实际返回才能产出 artifact
- artifact 验证要看 markdown 内容里是否真的引用了 reference_documents（这是 D3 模型的成立证据）

按 CLAUDE.md「调试纪律」要求，**症状级验证必须由用户在浏览器实际操作**，本任务在此阶段的 04-verification 不写「可发布」结论。

## 综合验收（CLI 部分）

| ID | 项 | 状态 | 备注 |
| --- | --- | --- | --- |
| AC1 | Studio diagram_set 下拉显示 143 行 | ✅（后端 API 已验证返回 143 行） | 前端实际渲染等浏览器验 |
| AC2 | Studio 选 set + version + goal 能创建 GenerationRun | ⏳ | 等浏览器 + 真实凭证 |
| AC3 | 生成成功后 artifacts 表新增一行 | ⏳ | 同上 |
| AC4 | agent paper 卡运行页可达 | ✅（card_decks 表有 paper，前端路由 /agent/run/paper 渲染） | |
| AC5 | document 路径 D3 落地 | ✅（API DTO + service + runtime 全链路接受 reference_document_ids，最多 5 个） | |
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
