# 词表扫描报告 · 2026-05-26

> v1.1 sprint W2 P0.1 sub-task：`scripts/migrate_v1.1_vocab.go --dry-run` 对全 Neo4j 关系类型的扫描结果
>
> task：`202605260800-v1.1-sprint-W2-P0.1-historic-migration`
> 主仓 HEAD：`acd4369`
> 扫描时间：2026-05-26T01:45:05-04:00
> 扫描环境：本地 docker-compose stack (codescalpel-server + neo4j; bolt://localhost:7687)

---

## 1. 报告目的

确认存量 Neo4j 数据是否含**非 canonical 词表**的边类型；如有，按 ADR-0001 §2.6 决定迁移方案（保留兼容映射 / 迁移到新名 / 删除）。

---

## 2. 命令记录

| 步 | 命令 | 用途 | 结果 |
|---|---|---|---|
| 1 | `docker compose ps` 检查 stack | 验证环境 | ✅ stack 已运行，neo4j HTTP :7474 200，bolt :7687 reachable |
| 2 | `go run scripts/migrate_v1.1_vocab.go --dry-run` | 扫描全部关系类型 | ✅ exit 0 |
| 3 | 解析输出 → 填本文 §3-5 | 报告生成 | ✅ 本 commit |

---

## 3. 当前关系类型分布（实测）

| 关系类型（type(r)）| 当前数量 | canonical 词表归属 |
|---|---:|---|
| CALLS | 305,972 | ✅ canonical (ADR-0001 §2.3 调用与引用) |
| CONTAINS | 1,884 | ✅ canonical (容器关系) |
| CFG_FALSE | 659 | ✅ canonical (ADR-0001 §2.4 短名兼容映射 ↔ CFG_FALSE_BRANCH) |
| CFG_TRUE | 659 | ✅ canonical (同上 ↔ CFG_TRUE_BRANCH) |
| DECLARES | 594 | ✅ canonical |
| READS | 390 | ✅ canonical (数据流) |
| CFG_NEXT | 301 | ✅ canonical (控制流) |
| DEFINES | 288 | ✅ canonical |
| WRITES | 256 | ✅ canonical (数据流) |
| IMPORTS | 76 | ✅ canonical (容器关系) |
| RETURNS | 76 | ✅ canonical (数据流) |
| ACCEPTS | 75 | ✅ canonical (数据流) |
| IMPLEMENTS | 45 | ✅ canonical (类型层级) |
| FIELD_OF_TYPE | 31 | ✅ canonical (类型成员) |
| DEFERS | 10 | ✅ canonical (控制流副作用) |
| TYPE_ASSERTS | 1 | ✅ canonical |

**总计**：16 种关系类型，311,317 条边。

---

## 4. 非白名单关系类型

**无**——所有 16 种存量关系类型都在 ADR-0001 + 短名兼容映射（ADR-0001 §2.4）内。

这意味着：
- 不需要立刻跑迁移（rewrite 模式）
- v1.1 P0.1 SHACL 校验在写入路径上线后，未来不会再有非白名单边被引入

---

## 5. 兼容映射建议

| 旧关系名 | 新关系名 | 当前实际状态 |
|---|---|---|
| CFG_TRUE | CFG_TRUE_BRANCH | **保留兼容映射**（ADR-0001 方案 A）。存量 659 条仍用短名，无需迁移 |
| CFG_FALSE | CFG_FALSE_BRANCH | 同上，存量 659 条 |

无其它需迁移的旧关系名。

---

## 6. 迁移决策

| 决策项 | 决定 | 理由 |
|---|---|---|
| 非白名单关系类型处理 | **N/A**（无非白名单类型）| §4 扫描结果证明数据干净 |
| 历史短名 (CFG_TRUE/CFG_FALSE) 是否真改为长名 | **保留短名兼容映射** | ADR-0001 方案 A 已定；migration 工具支持任何时候触发；当前数据量 (1,318 条) 也无紧迫性 |
| 是否在 v1.1 sprint 内跑 `migrate_v1.1_vocab.go` 真重写 | **不跑** | 没有需要 rewrite 的关系；rewrite 是预防性工具，存量数据已合规 |
| SHACL 校验上线后预防新非法边 | ✅ 已在 W1 P0.1 commit `617a56a` 落地（writer.go 调 ValidateEdgeWithEndpoints + ValidateBatchOutDegree）|

**结论**：本机部署 Neo4j 数据 100% canonical 合规。`migrate_v1.1_vocab.go` 作为预防性工具保留，未来若新接入项目带脏数据可随时调用。

---

## 7. 附录：扫描命令实际输出

```text
# Vocab 关系类型扫描报告
- 生成时间：2026-05-26T01:45:05-04:00
- 项目过滤：全部项目

## 当前关系类型统计
| 类型 | 数量 |
| --- | --- |
| CALLS | 305972 |
| CONTAINS | 1884 |
| CFG_FALSE | 659 |
| CFG_TRUE | 659 |
| DECLARES | 594 |
| READS | 390 |
| CFG_NEXT | 301 |
| DEFINES | 288 |
| WRITES | 256 |
| IMPORTS | 76 |
| RETURNS | 76 |
| ACCEPTS | 75 |
| IMPLEMENTS | 45 |
| FIELD_OF_TYPE | 31 |
| DEFERS | 10 |
| TYPE_ASSERTS | 1 |

无非白名单关系类型。
```

---

## 8. 状态

| 项 | 状态 |
|---|---|
| 骨架落盘 | ✅（W1 P0.1） |
| 真 Neo4j dry-run 跑 | ✅ 本次 W2 P0.1 完成 |
| §3 / §4 / §5 填实数据 | ✅ 16 种关系全列 |
| §6 决策建议落 | ✅ "不跑 rewrite，保留兼容映射 + 预防性工具" |

P0.1 W2 闭环。
