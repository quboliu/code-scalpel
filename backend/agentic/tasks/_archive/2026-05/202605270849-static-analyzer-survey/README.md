# 静态分析工具调研 — Code Scalpel v1.3 sprint 准备

## 文档导航

| 文件 | 作用 | 状态 |
|---|---|---|
| `01-research.md` | v1 初版（Claude） | ⚠️ 已过时，被 v3 替代 |
| `codex-review-brief.md` | v1 → codex 评审 prompt | 历史 |
| `02-codex-review.md` | codex v1 review 报告（含 12.1-12.5） | 历史，但 §12.1 事实校验表仍有效 |
| `03-research-v2.md` | v2 修订（polyglot worker 视角） | ⚠️ 已过时，被 v3 替代 |
| `04-architecture-tradeoff.md` | A/B/C 架构 trade-off + sprint 路线 | ✅ 当前（含 v2 修订段） |
| `codex-review-v2-brief.md` | v2 → codex 评审 prompt | 历史 |
| `05-codex-review-v2.md` | codex v2 review（R1-R6） | 历史 |
| **`06-research-v3.md`** | **最终调研（整合所有 codex review + Glean/Kythe/Stack Graphs 补充）** | ✅ **canonical** |
| `README.md` | 本文件 | — |

## 起点：直接看 `06-research-v3.md`

旧版本（01 / 03）已加 banner 指向 v3。

## 调研结论摘要（v3 §5 一行结论）

**polyglot worker B-core 是主线**（Java SootUp + Rust ra_ap_* 先做，C++/Py/TS POC 并行），
**Joern 在 W1 同步 benchmark**，
**CodeQL/Stack Graphs/Glean/Kythe 不进 main candidate**（license / archived / no release / 维护薄）。

## 当前 v1.2.1 已 land 的相关基础（不丢）

- worker-java-runtime / worker-rust-runtime 独立镜像（含 jdt.ls + rust-analyzer LSP fallback）
- writer 多层容错（orphan stub / cardinality dedup / domain mismatch drop / histogram 诊断）
- v1.2 javajdt / rustanalyzer 包代码已 land（但 wiring 不完整，作 fallback）

## 待执行（v3 §6 + 04 §5.2）

1. **W1**：SootUp POC + Joern benchmark + Glean schema 调研（**三路并行**）
2. **W1 决策点**：基于 Joern benchmark 结果，是走 B-core 还是 C 全量 Joern
3. **W2**：SootUp Java 21 spike（lambda/record/sealed/virtual threads）
