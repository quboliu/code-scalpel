# 05-交付总结：W2 P0.1 historic migration

> task-id：202605260800-v1.1-sprint-W2-P0.1-historic-migration
> 状态：✅ **闭环**（commit `ea1f2f2`）
> 完成时间：2026-05-26 01:45 EDT

---

## 完成项

| 项 | 状态 |
|---|---|
| 01/02/03/04/05/commands 5+1 文档 | ✅ |
| 真 Neo4j docker-compose 跑通 | ✅ |
| migrate dry-run 真扫描 | ✅ exit 0 |
| 扫描报告 §3-5 填实 | ✅ 16 种关系，311,317 条边 |
| §6 决策落盘 | ✅ "不跑 rewrite"|
| commit + 主仓 merge | ✅ `ea1f2f2` |

---

## 关键决策

1. **不跑 rewrite migration**：0 非白名单关系，存量数据合规
2. **保留兼容映射**：CFG_TRUE/CFG_FALSE 短名（ADR-0001 方案 A 已定）
3. **migrate 工具作为预防性保留**：未来若新接入项目带脏数据可随时调用
4. **SHACL 校验在 W1 P0.1 已上线**：commit `617a56a` 全路径接入，防新非法边

---

## 闭环

W2 P0.1 sub-task **闭环**。无 follow-up backlog（无脏数据）。
