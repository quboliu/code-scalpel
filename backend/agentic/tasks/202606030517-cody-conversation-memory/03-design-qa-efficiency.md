# 设计：QA 检索效率优化（收敛引导 + 合理 step 预算）

task: 202606030517-cody-conversation-memory

## 一、背景与诊断结论

QA 已 cutover 到统一循环（`UNIFIED_QA_ENABLED` flag 后）：
`AskQuestionStreamUnified` → `Engine.RunQA` → `executeFreeForm` → `AgentLoop.RunFreeForm` → native 流式循环。

live 实测一次问答 44 次 tool_start（其中 33 次 `search_in_files`、9 次 `list_package_contents` 多返回 null）。

### 过度调用的三个根因（基于代码证据，非推演）

1. **QA 无表面专属 system prompt 引导**。
   `RunQA`（engine.go:700-736）只设置 `surface=qa` + `skill_allowed_tools`，**不设** `skill_prompt` / `advisor_mode` / `skill_mode` / `custom_prompt`。
   因此 native 循环（loop.go:558-565 / 825-832）走**默认 `l.promptBuilder`**（`SystemPromptBuilder`）。
   默认 prompt（system_prompt.go）面向"生成结构化分析报告"，工作方式是"收集数据 → 深入分析 → 生成报告"，**没有**针对单轮问答的"够了就停、直接综合作答"的收敛引导。

2. **`hybrid_retrieve` 在 QA 白名单内（engine.go:688）但不在 graph_first.md 的工具选择表里**。
   LLM 不知道有这个"向量语义 + 关键词 + 图谱 RRF 融合"的强检索工具，于是退化为盲目 `search_in_files` 广撒网 + `list_package_contents` 逐包探。

3. **没有"此路不通就换方向"的引导**。
   `graph_first.md` Anti-patterns 只禁"同参数重复调用"；现有 workflow 段只说"不要重复调用相同参数的工具"。
   但 LLM 对同一目标用**邻近参数**反复探 `list_*`/`search_in_files` 撞 null 不受约束，于是 9 次 list + 33 次 search 堆叠。

### step / 工具预算现状

- `MaxSteps` 唯一来源 `l.cfg.MaxSteps`（config.go:36，env `AGENT_MAX_STEPS` 默认 **20**），三处循环（loop.go:512 / 764 / 1277）直接用。
- **无 QA 专属预算**。20 轮 × 每轮可并行多 tool → 轻松堆到 44 次调用。

## 二、目标与非目标

目标：在**不降低答案质量**前提下，收敛 QA 的工具调用次数。
非目标：不改 tool 实现、不改 loop 核心控制流、不改 contextmanager、不改其它表面（draw/ask/advisor/skill/code-agent）、不动用户分支。

## 三、方案（择优，最小且标准）

### 改动 1：QA 表面专属 system prompt 段（收敛引导）

在默认 `SystemPromptBuilder` 增加一个**非缓存**段 `SectionQAGuidance`，gate 在 `ctx.Options["surface"] == "qa"`：

- 非 QA 表面 → 返回空串，**零影响**（advisor/draw/skill 走各自 builder，本就不经过此段；code-agent/ask 经过默认 builder 但 surface≠qa，段为空）。
- 必须**非缓存**：`l.promptBuilder` 是跨表面共享单例（loop.go:177），缓存会把 QA 段泄漏给非 QA 会话。

段内容（高效检索策略）：
1. 优先 `hybrid_retrieve`（语义+关键词+图 RRF）定位，或针对性 `execute_cypher`；先 `list_packages` 拿全局再精准下钻，**不要**一上来 `search_in_files` 广撒网。
2. `list_*` / `search_in_files` 返回空/null → **换方向**（改用 search_entities / hybrid_retrieve / 调整范围），**绝不**对同一目标用邻近参数反复探。
3. 凑够证据即停，**直接综合作答**；QA 是问答不是生成长报告，答案简洁直答 + 必要证据（实体名/文件/数值），不强行铺满分析报告模板。

### 改动 2：QA 合理 max-steps 预算

- 在三处循环把 `l.cfg.MaxSteps` 换成 `l.effectiveMaxSteps(options)`：读 `options["max_steps"]`（>0 且 ≤ 全局上限时生效），否则回落 `l.cfg.MaxSteps`。**纯收紧**，不会放大。
- `RunQA` 在未被 caller pin 时设 `options["max_steps"]="12"`。
  - 12 轮对"列包 / 查调用关系 / 解释模块"绰绰有余（每轮可并行多 tool）；既够答好又不放飞。
  - 仍是上限不是固定步数，循环本就在"够了"时提前 break（contextMgr budget / LLM 不再发 tool_use）。

## 四、兼容性 / 回滚

- 改动 1：非 QA 表面段恒空，行为不变。回滚＝删段定义一行 + 函数。
- 改动 2：`max_steps` 缺省回落全局 20；其它表面不设此 option，行为不变。回滚＝循环改回 `l.cfg.MaxSteps`、RunQA 删一行。

## 五、no-downgrade 论证（核心约束）

- 工具白名单**不变**（QAGraphToolNames 全保留），能力面不缩。
- 引导是"先用更强的 hybrid_retrieve/cypher + 不空转"，是**升级检索策略**，不是砍工具。
- 12 步预算 > 正常 QA 所需步数（列包 1-2 步、查调用 2-4 步、解释模块 3-6 步），不会截断正常作答；只截断"撞 null 空转"的病态尾巴。
- budget 提前停 + LLM 自停逻辑不动，质量路径完整。

## 六、验证方案

- `go build ./...`、`go vet ./...`
- `go test ./pkg/api/graph/... ./pkg/agent/...`
- 新增单测：`surface=qa` 时默认 builder 含 QA 引导段且含 hybrid_retrieve 关键词；非 qa 时段为空；`effectiveMaxSteps` option 收紧/缺省回落。
- 绝不 docker/live（约束）。
