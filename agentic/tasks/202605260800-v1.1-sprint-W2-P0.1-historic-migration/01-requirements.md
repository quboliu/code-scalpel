# 01-需求分析：W2 · P0.1 historic Neo4j 数据扫描 / 迁移

> task-id：202605260800-v1.1-sprint-W2-P0.1-historic-migration
> 上游：kickoff §2.2 W2 P0.1

---

## 1. 背景

W1 P0.1 已经把 `scripts/migrate_v1.1_vocab.go --dry-run` 工具实施完整（含 preflight + 分批 5000 + JSON Lines report + rollback hint），扫描报告骨架 `docs/engineering/vocab-migration-report-2026-05-26.md` 也已落盘。

W2 P0.1 是**真实跑 dry-run 扫描 + 报告填实数据 + 决定是否真迁移**。

## 2. 目标

- 起本机 / dev 环境 Neo4j（docker-compose）
- seed gin demo（或更多 demo 项目）到 Neo4j
- 跑 `scripts/migrate_v1.1_vocab.go --dry-run --report-file=migrate-2026-05-26.jsonl`
- 解析 JSON Lines 报告填到 `docs/engineering/vocab-migration-report-2026-05-26.md` §3-5
- 决策：是否真跑 migration（视 §4 非白名单关系数量）

## 3. 非目标

- 不动 migrate 工具实现（W1 已完）
- 不动 ADR-0001（已稳）

## 4. 输入输出

| 输入 |
|---|
| `scripts/migrate_v1.1_vocab.go` |
| `docs/engineering/vocab-migration-report-2026-05-26.md`（骨架）|
| docker-compose Neo4j + seed gin |

| 输出 |
|---|
| `migrate-2026-05-26.jsonl` 原始 JSON Lines |
| `docs/engineering/vocab-migration-report-2026-05-26.md`（§3-5 填实） |

## 5. 约束

- dry-run 模式（不修改任何数据）
- 报告必须含真实数据 + git commit |
- 决策必须在报告 §6 明确

## 6. 风险

| 风险 | 缓解 |
|---|---|
| docker-compose 起不来 | 用户协作；如不通则降级"提交骨架，留 W3 接续" |
| Neo4j 数据脏（非词表关系）| 报告全部记录；§6 决策"延后真迁移 W3" |
| 部分项目数据丢失 | seed-gin 重跑保证 |

## 7. 验收

- ⏳ docker-compose Neo4j 起 + seed-gin 跑通
- ⏳ migrate dry-run 跑成功（exit 0）
- ⏳ JSON Lines 报告解析
- ⏳ `vocab-migration-report-2026-05-26.md` §3-5 填实数据 + §6 决策
- ⏳ commit
