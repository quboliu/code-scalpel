# 05-交付总结：W2 P0.3 agent A/B

> task-id：202605260810-v1.1-sprint-W2-P0.3-agent-ab
> 状态：⚠️ **partial 闭环**（commit `acd4369` + `1a23b71`）

---

## 完成项

| 项 | 状态 |
|---|---|
| 01/02/03/04/05/commands 5+1 文档 | ✅ |
| `CS_AGENT_GRAPH_FIRST_DISABLED` env var toggle | ✅ commit `acd4369` |
| `TestSystemPromptBuilder_GraphFirstDisabledByEnv` 单测 | ✅ |
| fixtures.yaml gin project_id 填实 | ✅ commit `1a23b71` |
| mock A/B pipeline 验证（compare.py 出 markdown）| ✅ |
| `docs/engineering/agent-ab-2026-05-26.md` partial 报告 | ✅ commit `1a23b71` |
| 真 A/B 跑 + token 下降量化 | ⏳ W3 G4 或用户协作 |

---

## 阻塞与折中

**主阻塞**：env var 是 process-level，真跑要 docker compose stop/up server 两次切 env，会断 dev。

**折中**：
- partial 状态 + commit 报告骨架 + §6 手动协作流程
- backlog §1.3 记录 "per-request toggle" 改进（W7 nightly CI 接入前必修）
- 真跑推到 W3 G4 baseline 一并跑（与 baseline 数据同时入库）

---

## 闭环结论

工具层全 ready；真 A/B 跑作为 W3 G4 的 deliverable。

W2 sprint 4 主线整体推进，partial 不阻断 W3。
