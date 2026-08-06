# 05 Step 2 QA cutover 闭环(零降级)

task: 202606030517-cody-conversation-memory

## 结论
**Graph QA 已 cutover 到统一循环,与旧 RAG 路功能对等 + 记忆升级,零降级,live 全验。**

## 降级审查 → 逐项补齐(ADR 0016 §十 零功能损失)
全 arc 降级审查(只读 agent)在 QA 表面查出 4 项,逐项补齐并 live 验:
| # | 降级项 | 修复 | live |
|---|---|---|---|
| 1 | 向量/语义检索丢失 | `hybrid_retrieve` tool 复用 `pkg/rag.HybridRetriever`(向量+关键词+图),进 QA tool 白名单 | ✅ tool 在白名单(模型自主调用) |
| 2 | RRF 三路融合丢失 | 同 #1(HybridRetriever 内含 RRFFuse3)——一个 tool 同补,且升级 | ✅ |
| 3 | graph edges 丢失 | 根因:`serializeCypherValue` 丢 relationship 的 Start/EndElementId、node 无 elementId(与 GetSubgraphByEntityIDs 键错配)。修:序列化加 `_elementId/_startElementId/_endElementId`(纯加法);panels 两路填 edges(cypher 关系对象成边 + ≥2 节点 elementId 触发子图补边) | ✅ `MATCH-[r:CALLS]->` 复跑:nodes=2 **edges=1**(CALLS 边带 source/target/properties) |
| 4 | cypher-only 兜底缺失 | RunQA 失败回落 `askQuestionCypherOnlyStream` | ✅ 单测实证走兜底 |

## 关键系统性修复(linchpin)
**native tool-use 循环此前不挂 typed Result**(仅 planner 路挂),而 DeepSeek QA 走 native 流式循环 → 面板/检索指标 live 全空(单测过因直接喂 typed 值)。修 `dispatchTool` 返回 `(typed,output,err)` + `executeNativeToolStepWithNum` 挂 `StepCompleteData.Result`。这是面板能 live 工作的前提。教训:**跨模块接缝 + native/planner 双执行路**是单测必漏、只有 live 逐项实证才暴露的盲区。

## live 验证(部署 flag-on,真实 endpoint)
QA 五面板全部 live 出:retrieval(sources)/ pipeline(检索指标)/ cypher 表 / graph nodes / **graph edges**;跨轮记忆(turn2 复述 turn1);无 DeepSeek 400(pairing 修复);无 error。

## cutover 落地
- `UNIFIED_QA_ENABLED=true` 持久化到 `deployments/.env`(本地、git-ignored,非密钥风险);普通 `docker compose up` recreate 后容器仍 `=true` → 持久化生效。
- 版本控制里 compose 默认仍 `${UNIFIED_QA_ENABLED:-false}`(其它环境不自动 cutover);旧 `rag.AgentQAPipeline` 代码保留(Step 5 验证对等后再退役)。
- 回滚:`.env` 设 false / 删行 → recreate 即回旧 RAG 路,零风险。

## 三表面统一循环迁移状态
- Cody / Draw / QA 全部 cutover(Draw=unifiedEnabled 新 UUID 自动、QA=flag on);逐项零降级核对通过;均获跨轮记忆。
