# 交付：QA 检索效率优化

task: 202606030517-cody-conversation-memory

## 任务目标

QA 一次问答调过多工具（live 实测 44 次 tool_start，33 次 search_in_files、9 次 list_package_contents 多返回 null）。在**不降低答案质量**前提下收敛调用。

## 诊断结论（三根因）

1. **QA 无表面专属 system prompt**：RunQA 只设 surface=qa + 工具白名单，不设 skill_prompt/advisor_mode，走默认 report-oriented prompt，缺单轮问答的"够了就停"收敛引导。
2. **hybrid_retrieve 在白名单但 graph_first 表里不可见**：LLM 不知道有强检索工具，退化为盲目 search_in_files 广撒网。
3. **无"此路不通就换"约束**：现有规则只禁同参数重复，未禁同目标用邻近参数反复探 list_*/search_in_files 撞 null。
- 预算现状：MaxSteps 全局默认 20，无 QA 专属，20 轮 × 并行多 tool → 堆到 44。

## 改动内容

1. **QA 引导段**（`pkg/agent/system_prompt.go`）：新增非缓存 `SectionQAGuidance`，gate 在 `Options["surface"]=="qa"`。内容：优先 hybrid_retrieve / 针对性 cypher 定位 → 空结果换方向不空转 → 够了直接综合简洁作答。非 QA 表面恒空，零影响。非缓存以防跨表面共享单例泄漏。
2. **QA step 预算**（`pkg/agent/loop.go`）：新增 `effectiveMaxSteps(options)`，读 `options["max_steps"]`，仅当 `0 < n < 全局` 时收紧，否则回落——**只降不升**。三处循环（streaming / native / planner）统一改用。
3. **RunQA 设预算**（`pkg/agent/engine.go`）：未被 caller pin 时 `options["max_steps"]="12"`。
4. **单测**：`TestEffectiveMaxSteps`（8 子用例）+ `TestSystemPromptBuilder_QAGuidanceOnlyForQASurface`。

## no-downgrade 论证

- 工具白名单不动，能力面不缩。
- 引导是升级检索策略（更强工具 + 不空转），非砍能力。
- 12 步 >> 正常 QA 所需步数，只截病态空转尾巴；budget 提前停 + LLM 自停逻辑未动。

## 验证

go build / go vet / go test ./pkg/api/graph/... ./pkg/agent/... 全绿；新测全 PASS。绝不 docker/live。

## 闭环结论

代码侧闭环：诊断 + 优化 + 单测全过，只动 QA 路。
**未闭环项（follow-up）**：引导对调用次数的实际收敛效果（44 → 合理区间）需在 live 上以真实问答验证 tool_start 计数，本任务受"绝不 docker/live"约束未做，留作后续症状级验证。
