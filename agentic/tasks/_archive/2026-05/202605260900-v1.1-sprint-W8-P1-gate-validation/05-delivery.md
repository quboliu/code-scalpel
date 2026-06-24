# 05-交付总结：W8 P1 gate 验收准备

> task-id：202605260900-v1.1-sprint-W8-P1-gate-validation
> 状态：✅ **准备工作闭环**（实际验收待 user 协作执行）

---

## 完成项

| 项 | commit |
|---|---|
| 01-requirements.md | 本次 |
| 05-delivery.md (本文档) | 本次 |
| `docs/release/v1.1.0-p1-validation.md`（含 5 段 checklist A-F） | 本次 |
| `docs/release/v1.1.0-demo-script.md`（5 分钟视频脚本） | 本次 |
| `docs/release/v1.1.0-mcp-client-setup.md`（Claude/Cursor/Codex 接入）| 本次 |
| `docs/release/v1.1.0-release-note.md`（30 commit history + 升级指南）| 本次 |

## 关键交付

### v1.1.0-p1 验收 checklist (A-F)

预计 user 总时间：75-120 分钟

- A. 代码 + 测试基线（5 min，自验）
- B. Docker stack + baseline（5 min）
- C. Agent A/B 完整量化（10-15 min，W7 调整后标准）
- D. MCP 客户端接入（20-30 min）
- E. v1.0 兼容性回归（5 min）
- F. Demo 录 + tag（30-60 min）

### MVP demo 脚本

5 分钟分段：开场 / P0.1 词表 / P0.2 增量 / P0.3 graph-first / P0.4 benchmark / 收尾

含每段：
- 画面（终端 / IDE / 浏览器）
- talk track（中文台词）
- 操作（实际命令）

### MCP 客户端接入

含 Claude Desktop / Cursor / Codex CLI 三家 JSON config 模板，可直接复制改路径。

---

## 待 user 协作

W8 真实验收（A-F checklist 跑通 + demo 录 + tag）由 user 在合适时机执行。所有脚本与文档到位，user 不需要决策细节，只需按 checklist 跑。

---

## 闭环

W8 准备工作闭环。v1.1 sprint W1-W8 代码 + 文档 + 准备工作全部到位。

---

## v1.1 sprint 总览（W1-W8）

| 周 | 主线 | 主要 commit | 状态 |
|---|---|---|---|
| W1 | P0 foundation | 617a56a / b257be9 / ... | ✅ |
| W2 | P0 incremental + benchmark | 8d17a65 / 4028dd7 / ... | ✅ |
| W3 | MVP gate prep | f19e6b8 / ed62792 / 36e08f3 / 9fed9c1 | ✅ |
| W4 | MVP gate 验收 | 待 user demo + tag | ⏳ |
| W5 | P1.1 MCP playbook | 5e17b5e | ✅ |
| W6 | P1.2 synthesized edges | 8570689 | ✅ |
| W7 | nightly + per-request toggle + A/B | 71c9608 / 0e247d3 / 4d26b1b / 2613978 | ✅ |
| W8 | P1 gate 验收 | 本 task：准备工作 ✅；user 协作 ⏳ |
| W9-W16 | Optional (P2) | 未启动 | ⏸️ |

v1.1 sprint 计 ~32 个 commit，零 P0 blocker，全自动化测试通过。
