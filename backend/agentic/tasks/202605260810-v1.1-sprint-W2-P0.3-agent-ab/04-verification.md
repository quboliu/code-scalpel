# 04-验证：W2 P0.3 agent A/B

> task-id：202605260810-v1.1-sprint-W2-P0.3-agent-ab
> 状态：⚠️ **partial 闭环**（工具到位 + 报告骨架；真 A/B 跑待 W3 G4 或用户协作）

---

## 实测结果

| 项 | 状态 | 备注 |
|---|---|---|
| graph_first env toggle 加 | ✅ | commit `acd4369` `CS_AGENT_GRAPH_FIRST_DISABLED` |
| 单测 `TestSystemPromptBuilder_GraphFirstDisabledByEnv` | ✅ | go test ./pkg/agent/... 通过 |
| docker-compose stack 起 | ✅ | server healthy + neo4j + postgres up |
| /api/v1/auth/login 实测 | ✅ | 拿 Bearer token 成功 |
| fixtures.yaml gin project_id 填实 | ✅ | d90cc154-... |
| Mock A/B pipeline 跑通 | ✅ | baseline + feature 各 2 runs；compare.py 出 markdown 表 |
| 真 A/B 跑（baseline + feature 各 9 runs）| ⏳ | 阻塞：需 server restart 切 env，影响 dev；待 W3 G4 或用户手动 |
| token 下降 ≥ 20% 验收 | ⏳ | 待真跑 |
| 报告 commit | ✅ | partial 报告 `1a23b71` |

## 闭环结论

**partial 闭环**：工具全到位 + 单测过 + mock pipeline 通；真跑等 W3 G4（baseline 一并跑）或 W7 nightly CI（自动化避开 restart）。

详 backlog §1.3（per-request toggle 改进推 W7）。
