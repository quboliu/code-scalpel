# 05 交付总结与闭环

task: 202607101216-draw-agent-root-redesign · 状态：**已闭环**

## 变更说明

**铲除 ir_graphviz（用户裁决）**：drawio 生成唯一路径 = direct。删除 `drawio_ir.go`/`drawio_mode.go`/IR 测试、工具 `ir`/`current_ir` 参数、`runtimeconfig.DiagramSettings` 全家（Snapshot/Public/Patch/UpdateDiagram/常量/校验）、`PUT /agent/config/diagram` 端点、前端 `agentConfig.ts` 类型与 openapi 条目；ADR 0030 的 drawio 部分标记 Superseded；存量 runtime_config JSON 的 legacy `diagram` 键读取兼容（回归测试锁定）。

**提示词体系工业级重写（Codex/Claude Code 工具指令密度）**：
- `cheatDrawio` 旗舰规格：心智模型 / 生成前规划流程（数节点→定网格→算画布→逐点坐标）/ **容器相对坐标数学**（历史缺失的关键事实）/ 样式字典复用 / 输出 token 预算（>40 节点如实告知用户拆分，禁擅自缩水）/ 正反例对照 / 校验反馈修复协议——seed 与 fallback 单一事实源（seed 直引 Go 常量），drawio 的 DB 绕过特例删除
- `PromptDrawAgentLoop` 新增：工具预算（单轮≤5 次；模板检索仅用户点名才用）、**失败协议**（超时≠意图太长；禁缩水/禁换引擎/禁拆步自救；同一工具 2 败必停手如实报告）
- `PromptEngineLock(engine)`：画布引擎为会话唯一合法值，与服务端锁同一套说辞
- 六工具描述按「何时用/何时不用/参数硬约束/输出契约/失败对策」重写
- draw 专属 `NewDrawPromptBuilder`：剔除代码分析污染段（报告式输出格式、list_packages/list_projects 误导）

**执行层诚实化**：
- 安全分类器注入正则对 `ToolCategoryGeneration` 豁免（根治 exec() 误杀），解释器/路径类保守如旧
- 生成类工具独立步预算 `AGENT_GENERATION_STEP_TIMEOUT=240s`；draw 会话总闸 `AGENT_DRAW_MAX_TIMEOUT=10m`；生成类豁免瞬态自动重试（不再双倍烧预算）
- 引擎锁静默覆写 → 显式教学式报错（含【恢复指引】）；漏传 engine 补齐不算违规
- 失败 observation 注入恢复指引（超时/网络类），错误截断 500→2000 字符
- 内层生成调用显式 `MaxTokens=8192`（`agent.CompletionRequest` 增字段并贯通 adapter）；DB generation.timeout 90s→5m、compose 兜底 300s

## 验证结论

用户案例原话重放（M1）从「7 步 6 败 270s 会话失败」变为「1 次调用产出 50 cell 合法 mxXML」；M2/M3/M5/M6/M9 全绿；M4/M7/M8 单测覆盖。`make gate` / `npm run check` 双仓门禁绿。详见 04。

## 遗留与后续（已登记，不阻塞闭环）

1. **studio 前端全功能测试样例库**（用户新指令，最高优先）：SQL 系统测试式覆盖矩阵，先让样例把前端已知边界缺陷（切文件不中断流的跨文件写入、陈旧闭包丢标注、dsl 半成品持久化、失败清标注、转图表硬编码 mermaid 等——见取证报告包 B）钉出来，再修
2. studio-edit 标注编辑管线加固（包 C：几何进 prompt、截断上报、哨兵加固、渲染校验接入、DTO 上限）
3. 其余 6 引擎 skill 同密度重写（本轮已结构对齐）
4. 平台怪癖：未知 API 路径 HTTP 200 + "404 page not found" body（NoRoute 与中间件状态码互踩）
5. `retrieve_diagram_template` 以 `uuid.Nil` 身份检索（用户私有模板不可见）
