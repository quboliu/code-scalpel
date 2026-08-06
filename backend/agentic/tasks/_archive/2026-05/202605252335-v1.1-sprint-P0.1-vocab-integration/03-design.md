# 03-方案设计：vocab 完整接入 + 双模型并行实施

> task-id：202605252335-v1.1-sprint-P0.1-vocab-integration

---

## 1. 总策略：双 codex 模型并行 A/B 跑

按用户要求"codex 使用 spark + 默认 gpt-5.5 high 同时用"：

| Track | Worktree | Codex 模型 |
|---|---|---|
| **A (Spark)** | `feat/v1.1-sprint.P0.1-vocab.spark` | `gpt-5.3-codex-spark`（`-m` 显式） |
| **B (GPT-5.5 High)** | `feat/v1.1-sprint.P0.1-vocab.gpt55h` | 默认（`-m` 不传，config.toml: `gpt-5.5` + reasoning_effort=high） |

两个 worktree 从同一 main HEAD 起，**跑同一 prompt + 同一文件清单**。跑完后 Claude 端：
1. diff 两份分支的实现差异
2. 评估哪个质量更优（覆盖完整 / 测试设计好 / 实施风格符合 codebase）
3. 选优一份 / 取并集 / 必要时合并两份精华
4. 合 main

claude 端额外承接：ADR-0003 Go 列填充 + 扫描报告（与代码任务独立）。

## 2. Codex 双模型 prompt（共用）

完整 prompt 见各自 commit message 的 `prompt:` 字段；要点：

- 完整审视 `pkg/graph/neo4j/writer.go` 全部写入路径，确认 ValidateEdgeWithEndpoints / ValidateBatchOutDegree 都已正确调用
- 补 single-edge 路径的 validation（如 `WriteEdges`, single Cypher write）
- 写 `pkg/graph/neo4j/writer_e2e_test.go`：用 testcontainer / 已有 docker-compose Neo4j 起服务，跑真 gin analyzer 产出边，断言全部合法（不应该有 reject）
- e2e 测试必须能 `go test -tags=integration ./pkg/graph/neo4j/...` 跑（或类似 build tag）

## 3. Claude 端任务（A/B 之外）

| 子项 | 文件 | 验收 |
|---|---|---|
| ADR-0003 Go 列填充 | `docs/adr/0003-vocabulary-coverage-matrix.md` | 19 个 type 至少 70% 标 ✅/⚠️/❌ 而非"待填" |
| 扫描报告骨架 | `docs/engineering/vocab-migration-report-2026-05-26.md` | 含表头 + dry-run 命令 + 真跑后填数据 |
| 实际跑 dry-run 扫描 | `scripts/migrate_v1.1_vocab.go --dry-run` | 真 Neo4j → 输出统计入扫描报告 |

## 4. 选优合并标准

两份 codex 跑完后，按以下顺序评 best：

1. **覆盖完整性**：是否真的覆盖了所有写入入口（grep `tx.Run.*MERGE\|tx.Run.*CREATE` 看是否都加了 validation）
2. **测试质量**：e2e test 是否真起 Neo4j、是否真跑 analyzer、断言是否真验所有边合法（不是只看是否 reject）
3. **代码风格**：与 codebase 现有惯例一致（错误处理 / log / 命名）
4. **不破坏**：单测 + go vet 全过

如果 A/B 都过 + 难分高下，**取 Spark 那份 commit**（更专注代码的模型）。如果一份明显胜出，选胜出的。如果两份各有强项，Claude 在主 worktree 写第三版合精华。

## 5. W1 时间预算

| 步 | Claude | Codex A | Codex B |
|---|---|---|---|
| D1 上午 | 文档落盘 + 派 codex 双跑 | spark 跑 P0.1 | gpt55h 跑 P0.1 |
| D1 下午 | ADR-0003 Go 列填充 + 扫描报告骨架 | 完成 + commit | 完成 + commit |
| D2 上午 | 跑真 Neo4j dry-run → 入扫描报告 | — | — |
| D2 下午 | diff 两份 codex + 选优 + 合 main | — | — |
| D3 | merge + e2e 验证 + W1 P0.1 收尾 | — | — |

预计 P0.1 端到端 2-3 个工作日。

## 6. 风险点

| 风险 | 缓解 |
|---|---|
| 双模型实施结果差距大且都不及格 | 直接派第三个 codex 任务（用更详细 prompt）/ Claude 主写 |
| testcontainer 在本机起不来 | 改用 docker-compose neo4j 标准 stack |
| 真 gin demo 数据 SHACL 校验失败（旧数据脏）| 暴露后走 ADR-0001 §2.6 历史数据迁移流程；本 task 至少记录 issue |
| 扫描报告依赖部署 / 用户互动 | Claude 主动跑；如部署不通则降级为"骨架 + 模拟数据" |
