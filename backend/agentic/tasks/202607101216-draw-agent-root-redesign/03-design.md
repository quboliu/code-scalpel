# 03 方案设计 — Draw Agent 根治性重设计

task: 202607101216-draw-agent-root-redesign

## 设计原则（用户裁决落地）

1. drawio 生成唯一路径 = direct（LLM 手写带坐标 mxXML），布局自由度归还用户与模型；质量靠**工业级 prompt 工程**（Codex / Claude Code 工具指令密度：用途、何时不用、参数语义、硬边界、失败协议、正例反例）而非确定性布局投机。
2. **执行层必须与提示词承诺一致**：提示词说「生成一张完整图」，执行层就要给够时间和 token；提示词锁引擎，执行层就显式报错而非静默改写。层与层不许互相欺骗。
3. 失败 observation 是提示词工程的一部分：错误文本必须回答「哪条假设错了、接下来允许/禁止做什么」。

## 变更一：ir_graphviz 零残留清除

- 删除 `drawtools/drawio_ir.go`、`drawio_ir_test.go`、`drawio_mode.go`
- `generate_source.go`：删模式分支，drawio 恒走 `generateDrawioXMLDirect`；结果去掉 `ir` 字段
- `modify_source.go`：删 `current_ir` 参数与 `editDrawioIR` 路径及其描述文案
- `save_diagram.go`：删 `ir` 入参与持久化透传（核对 diagramset 侧字段，仅去写入，不动存量数据）
- `pkg/runtimeconfig/runtime_config.go`：删 `Diagram.DrawioLayoutMode`（Effective/Snapshot/Patch 三处 + 校验 :599 + 三处默认值）；PUT `/agent/config/diagram` 相应收窄（未知字段按现行 ShouldBindJSON 语义忽略）
- `seed_engine_skills.go`：`enginePromptDrawio` 以 direct 语义全量重写（见变更五）
- `pkg/api/drawchat/service.go:175-177`：**删除 drawio 绕过**，与其它引擎同权走 DB skill 优先 → 硬编码 fallback；fallback `cheatDrawio` 与 seed 内容同源（seed 引用同一 Go 常量，单一事实源，杜绝再次语义分叉）
- 测试同步：`drawio_xml_test.go`/`excalidraw_json_test.go`/`source_repair_test.go`/`runtime_config_test.go`/`config_handler_test.go`
- 前端：`agentConfig.ts` 删 `DiagramPatch.drawio_layout_mode` 及 UI 引用；`openapi.yaml` 删字段；`npm run gen:api` 重生成

## 变更二：执行层诚实化（pkg/agent）

1. **按工具类别的单步超时**：`Tool` 接口新增可选 `StepTimeout() time.Duration`（或以 `Category()==CategoryGeneration` 判定），`loop.go:709` 取 `max(cfg.StepTimeout, tool.StepTimeout())`。生成类（generate_diagram_source / modify_diagram_source / explain_diagram）默认 **240s**，新 env `AGENT_GENERATION_STEP_TIMEOUT` 可调。
2. **生成类工具豁免瞬态自动重试**（`loop.go:716-721`）：超时重放几乎必然复现且烧双倍预算；改为交还模型按失败协议决策。
3. **draw 会话总闸**：`RunDrawChat` 经 options 传 `max_timeout=10m`（`executeFreeFormWithImages` 支持 options 覆盖，仅允许调高到新 env `AGENT_DRAW_MAX_TIMEOUT`，默认 10m）——容纳 1 次长生成 + 1 次修复 + 对话轮次。
4. **引擎锁显式化**：`applyForcedEngineArg` 静默覆写改为**校验报错**：模型传非画布引擎 → 工具立即返回 `engine is locked to "drawio" for this canvas (you passed "mermaid"). Retry the SAME request with engine="drawio". Do NOT switch engines, do NOT reframe the intent for another engine.`（0 成本失败，快过 240s 垃圾生成；配合提示词锁，触发应趋近于零）
5. **安全分类器收窄**：`safety.go` 通用注入正则只对**执行语义工具**生效（execute_shell/run_command/write_file/edit_file/delete_file 规则内 ArgPatterns 化），内容生成/只读工具的自由文本参数不扫注入模式。附单测：draw 意图含 `exec()`/`rm -rf` 文案不再拦，`execute_shell` 含 `rm -rf` 仍拦。
6. **失败 observation 带协议**：`loop.go` 错误包装处按错误类别注入恢复指引（超时/校验失败/引擎锁/安全拦截），错误截断 500→2000 字符保留渲染诊断。
7. **内层生成调用预算**：生成工具显式传 `MaxTokens=8192`（不再吃 `DEEPSEEK_MAX_TOKENS=4000` 全局默认）；compose `DEEPSEEK_TIMEOUT` 90s→300s（HTTP client 上限须 ≥ 步超时 240s）。

## 变更三：draw 专属提示词架构（pkg/agent + drawchat）

`SkillPromptBuilder` 增加 surface 感知（options["surface"]=="draw" 时）：
- 剔除代码分析 `output_format` 段与 `skill_guidelines`/`skill_environment` 中不适用内容
- 注入 draw 专属段（吸收 `skills/draw_agent/SKILL.md` 从未生效的纪律）：
  - **引擎锁**：当前画布引擎是唯一合法值；生成/修改工具的 engine 参数必须等于它；引擎困难 ≠ 换引擎的理由
  - **工具预算**：单轮最多 5 次工具调用；`retrieve_diagram_template` 仅当用户明确要模板/风格参考时调用
  - **失败协议**：超时 = 系统时间预算问题，不是意图太长/图太复杂——禁止缩水意图、禁止换引擎、禁止拆步自救；同一工具失败 2 次必须停手，用一两句话向用户如实报告（报告里说明是哪类失败）
  - **输出契约**：一两句中文说明画了什么/改了什么，禁止 ``` 围栏
- 图谱工具段条件化：无 project 上下文时明确「图谱工具不可用，不要尝试」，白名单同步裁剪

## 变更四：六个绘图工具描述重写（Claude Code 密度）

每个工具描述统一含：一句话用途 → 何时用/何时不用 → 参数语义与硬约束 → 输出契约 → 失败模式与对策。重点：
- `generate_diagram_source`：intent 写法指引（描述内容与结构，不写语法；详尽是优点，超时与意图长度无关）；engine 锁定说明
- `modify_diagram_source`：小改动（改色/改文字/改样式）必须走 `cell_patches` 确定性直改，禁止全量重写；有 `diagram_set_id` 禁止回贴全量源码
- `retrieve_diagram_template`：加「何时不要用」（默认不用；仅用户点名要参考时）

## 变更五：drawio direct skill 旗舰重写（单一事实源）

新的 `cheatDrawio`（Go 常量，seed 与 fallback 共用）扩为完整规格书，结构：
1. 输出协议（只出完整 mxXML；宁减装饰不出半截）
2. 文档骨架与底座 cell（正例 XML）
3. 顶点/连线/容器/泳道的完整属性语义 + 常错反例（geometry-as-attribute、悬空 edge、vertex 缺 mxGeometry、id 重复）
4. **布局规划流程**（先数节点 → 定网格列数 → 估画布尺寸 → 再写 XML）：间距/尺寸/容器 padding 数学；分层架构图、流程图、泳道图三种模式的坐标模板
5. **token 预算纪律**：短 id（n1/e1）、短标签、样式集中复用；节点 >40 时不擅自缩水——如实告知用户建议拆分，由用户决定
6. 修复反馈处理协议（校验器报错类型 → 对应修法）
7. 完整小型正例（一张 8-10 节点分层图的合法 mxXML 全文）

其余 6 引擎 seed 本轮仅结构对齐（加引擎锁与输出协议段），同密度重写另立任务。

## 回滚 / 灰度 / 监控（P 级）

- 回滚：单 commit revert 即回旧行为；`drawio_layout_mode` 删除对存量 runtime_config JSON 只读兼容（未知字段忽略，04 验证）
- 灰度：本项目单实例 dev 栈，直接部署；重放案例 + 边界矩阵作为放行门
- 监控：`AgentToolCallsTotal{tool,failed}`、`AgentToolCallDuration` 既有指标观察生成工具失败率/时长分布；会话表 `total_tool_errors`

## 验证方案（04 执行）

**单测**：safety 类别收窄（正/反例）、引擎锁报错文案、draw 段落装配（无报告段、含失败协议）、生成类超时与重试豁免、seed/fallback 同源断言。
**部署后边界矩阵**（真实栈，症状级）：
| # | 场景 | 预期 |
|---|---|---|
| M1 | 用户案例原话重放（drawio，含 exec() 字眼长意图） | 不误杀、不换引擎、≤240s 出合法 mxXML 上画布 |
| M2 | drawio 超长意图（>2000 字） | 正常生成或如实报告，不缩水自救 |
| M3 | drawio 空画布 + 简单意图 | 快速成功 |
| M4 | drawio 已有图 + 框选批注改样式 | 走 cell_patches 直改，不全量重写 |
| M5 | 模板检索无果 | 不再默认浪费首步（仅点名才查） |
| M6 | mermaid 画布对照组 | 行为不回退 |
| M7 | 渲染服务停机（mermaid 校验 fail-open） | 生成仍交付并提示未校验 |
| M8 | 模型强行传错 engine（构造） | 收到锁定报错并按协议纠正 |
| M9 | `/agent/config` GET/PUT | diagram 段无 drawio_layout_mode，存量 JSON 读取无错 |
