# 词表扫描报告 · 2026-05-26

> v1.1 sprint W1 P0.1 sub-task：`scripts/migrate_v1.1_vocab.go --dry-run` 对全 Neo4j 关系类型的扫描结果
>
> task：`202605252335-v1.1-sprint-P0.1-vocab-integration`
> 主仓 HEAD：`a945b96`

---

## 1. 报告目的

确认存量 Neo4j 数据是否含**非 canonical 词表**的边类型；如有，按 ADR-0001 §2.6 决定迁移方案（保留兼容映射 / 迁移到新名 / 删除）。

本报告是 ADR-0001 词表 canonical 化的"数据现状"快照，给 v1.1 实施 sprint 的迁移决策提供依据。

---

## 2. 命令记录

| 步 | 命令 | 用途 |
|---|---|---|
| 1 | `docker-compose up -d neo4j postgres` | 起 stack |
| 2 | `make seed-gin`（已自动化）| 加载 gin demo 数据到 Neo4j |
| 3 | `go run scripts/migrate_v1.1_vocab.go --dry-run --report-file /tmp/vocab-scan.json` | 扫描全部关系类型 |
| 4 | 解析 `/tmp/vocab-scan.json` → 填本文 §3-5 数据 | 报告生成 |

---

## 3. 当前关系类型分布

> 数据来源：扫描命令 step 3 输出（待真跑后填）

| 关系类型（type(r)）| 当前数量 | canonical 词表归属 |
|---|---:|---|
| _待真跑后填_ | _-_ | _-_ |

---

## 4. 非白名单关系类型

> 即 ADR-0001 18 NodeType + 32 EdgeType 之外的关系名

| 关系类型 | 数量 | 推测来源 | 建议处理 |
|---|---:|---|---|
| _待真跑后填_ | _-_ | _-_ | _-_ |

如果有：参考 ADR-0001 §2.6 处理（兼容映射 / 改名 / 删除）。

---

## 5. 兼容映射建议

> 短名 vs 长名 / 历史名映射

| 旧关系名 | 新关系名 | 兼容理由 |
|---|---|---|
| CFG_TRUE | CFG_TRUE_BRANCH | ADR-0001 方案 A 兼容映射保留 |
| CFG_FALSE | CFG_FALSE_BRANCH | 同上 |
| _待发现填_ | _-_ | _-_ |

---

## 6. 迁移决策

| 决策项 | 建议 | 责任人 / 时机 |
|---|---|---|
| 非白名单关系类型处理 | _待 §4 完成后决定_ | Claude / v1.1 sprint W2 |
| 历史短名是否保留长名兼容映射 | 保留（ADR-0001 方案 A 已定）| —— |
| 是否在 v1.1 sprint 内跑 `migrate_v1.1_vocab.go` 真重写 | 视 §4 严重度 | Claude / 用户决策 |

---

## 7. 附录：扫描命令实际输出

```text
（待真跑后贴）
```

---

## 8. 状态

| 项 | 状态 |
|---|---|
| 骨架落盘 | ✅（本文档）|
| 真 Neo4j dry-run 跑 | ⏳（待 docker-compose stack 跑起或本机 Neo4j 数据可用时执行）|
| §3 / §4 / §5 填实数据 | ⏳ |
| §6 决策建议落 ADR / commit | ⏳ |

---

**备注**：本报告是骨架。真实数据需在能访问真 Neo4j（demo 或 prod 任一）时跑命令填充。如本机无 Neo4j 数据，可在 v1.1 sprint W2 找用户协作跑一次（约 10 分钟）。
