# 04-验证：W2 P0.1 historic migration

> task-id：202605260800-v1.1-sprint-W2-P0.1-historic-migration
> 状态：✅ **闭环**（commit `ea1f2f2`）

---

## 实测结果

| 项 | 状态 | 备注 |
|---|---|---|
| docker-compose Neo4j 起 | ✅ | codescalpel-server up 4 hours healthy；neo4j HTTP :7474 200；bolt :7687 reachable |
| seed-gin 跑通 | ✅ | gin (default sample) 已 seed，project_id d90cc154-... |
| migrate dry-run 跑 | ✅ | `go run scripts/migrate_v1.1_vocab.go --dry-run` exit 0 |
| JSONL 报告解析 | ✅ | 16 种关系类型，311,317 条边 |
| 报告 §3-5 填实 | ✅ | `docs/engineering/vocab-migration-report-2026-05-26.md` 完整填写 |
| §6 决策落盘 | ✅ | "不跑 rewrite，保留兼容映射"+ "W1 SHACL 校验已上线防新非法边" |
| commit | ✅ commit `ea1f2f2` |

## 关键发现

- **0 个非白名单关系类型** —— 存量数据 100% canonical 合规
- CFG_TRUE / CFG_FALSE 短名各 659 条（ADR-0001 §2.4 兼容映射保留）
- 主要边类型分布：CALLS 30 万（98%）/ CONTAINS 1884 / 其它 < 1000

## 闭环结论

W2 P0.1 全部目标完成，迁移决策：**不跑 rewrite，预防性工具保留**。
