# 05 交付总结与闭环

## 文档信息

- Task ID: 202606081408-graph-query-snapshot-module
- 日期: 2026-06-08
- 状态: **核心闭环（S-1..S-4 全部 land + 验证）**；S-5 评估后延期为独立 follow-up

## 1. 变更说明（按切片）

为图谱查询立一套读路径深模块缝（候选 #2 + #6），strangler 渐进、对等才 cutover：

| 切片 | 内容 | commit |
| --- | --- | --- |
| S-1 | `SearchReader` 缝 + neo4jstore/memstore；RAG 脱 Neo4j 可单测（头牌） | 69109db5 |
| S-2 | `TraversalReader`+`InsightReader` 缝；graph_advanced 两工具脱裸 ExecuteRead | 66138a1d |
| S-3 | `CFGReader` 缝；CFG 参数化 `$funcId`，灭字符串插值 + 死代码 | 8f607469 |
| S-4 | `RawReader` 逃生口缝；5 调用方收口，ExecuteCypherQuery 仅剩 adapter 一处 | 9e534093 |

最终缝形态（pkg/graph/query）：`SearchReader / TraversalReader / InsightReader / CFGReader / RawReader` 五个角色接口 + 域类型；两 adapter `neo4jstore`(prod) / `memstore`(test)。设计经 Design-It-Twice 四版对比 + grilling 钉死（端口形态化 + RawRead 逃生口；Plan 直绑 irv1；角色接口按需引入）。

## 2. 已完成项（核心摩擦全封）

- ✅ **子图快照缝存在**：五个角色接口缝（候选 #2「无快照模块」解决）。
- ✅ **Cypher 四处泄漏全封**：RAG(S-1) / agent graph_advanced 裸 ExecuteRead(S-2) / service.go CFG 字符串插值(S-3) / agent+mcp execute_cypher 逃生口(S-4)。
- ✅ **RAG 可测**（候选 #6）：内存 fake 脱 Neo4j 单测。
- ✅ **安全为结构保证雏形**：scope 必填参数、读接口无写方法、RawReader 单点只读校验、参数化灭注入。
- ✅ 构建/vet/全量单测全绿；真实 endpoint 症状级冒烟全过（读路径/写拦截/参数化注入安全/统计/agent 回归）。

## 3. 延期项（独立 follow-up，非缺陷）

- **S-5 Recipes 塌缩**（agent verb 工具数据驱动去重）：与 codex 评审 + 用户拍板后，**收口为「设计就绪的延期项」**，设计落 `followup-s5-recipes-catalog.md`。延期理由（2026-06-08）：(1) MCP 暂无外部消费者，跨表面重复痛点休眠；(2) "便于后续重构"的解耦承重层已由 `pkg/graph/query` 五个缝就位，剩下只是注册层样板；(3) 这些 agent 工具结构体浅但无害，为休眠需求改生产 agent 表面风险/收益不对称。MCP 保持现状能跑。**关键修正**：将来若统一 MCP，不走 map-handler（会丢 schema 保真且无法 live 验证），应保留 typed 入口仅共享元数据（codex 评审）。
- **S-4+ 未来扩展**（Layers 动态边 / Snapshot 版本 / 跨项目）：按 03 设计为「按需开」——当前无消费者（GOAL 动态观测阶段未起），缝已留零默认扩展位，待真实消费者出现再做（不投机造死代码）。
- **其余 ~20 个 delegator 图工具上缝**：它们是对 typed client 方法的安全委托（无裸 Cypher/无泄漏），上缝仅加测试性、价值低面大，并入 S-5 一并考量。

## 4. 闭环结论

- 候选 #2（子图快照缝 + 封 Cypher 泄漏）+ #6（RAG 可测）：**达成并验证**。
- 四切片各自 build+unit+commit+push，最后统一真实 endpoint 冒烟全绿。
- 回归冒烟随时 `scripts/agent-loop-smoke.sh`；图查询缝在 `pkg/graph/query`，后续切片在其上扩。
- 纪律遵从：垂直切片、对等才 cutover、真实验证、凭证不落盘；S-5/未来项诚实延期记账，不盲扫不糊弄。
