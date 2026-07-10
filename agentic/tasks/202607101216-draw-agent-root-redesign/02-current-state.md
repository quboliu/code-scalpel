# 02 现状分析 — Draw Agent 链路解剖（证据驱动）

task: 202607101216-draw-agent-root-redesign

> 取证方式：三路源码深读 + 主 agent 亲验承重点 + 运行产物（`agent_sessions`/`agent_steps` 库表还原真实失败会话）。

## 一、真实失败会话（运行产物，session `aa1f9a90`，2026-07-10 15:38）

| 步 | 工具 | 结果 | 根因归属 |
|---|---|---|---|
| 1 | retrieve_diagram_template(drawio) | 成功但 `[]` | 工具描述「优先调用此工具」诱导浪费一步 |
| 2 | generate_diagram_source(drawio) | 0s：`safety: … potentially dangerous pattern detected` | 意图含 `exec(`（Linux 系统调用），撞 `safety.go:92` 注入正则 |
| 3-4 | 缩短意图重试 ×2 | 各 60s `context deadline exceeded` | 30s stepCtx × 瞬态自动重试翻倍 |
| 5 | **engine=mermaid** | 60s 超时 | 引擎无提示词锁定；服务端静默覆写不反馈 |
| 6 | mermaid | deepseek 网络 i/o timeout | 网络瞬断 |
| 7 | mermaid | 60s 超时 → 会话 270s failed | 5m 总闸耗尽 |

## 二、执行链关键坐标（已亲验）

- 入口：`pkg/api/drawchat/handler.go:29-31` → `service_unified.go:89-170 runUnified`
- 循环：`pkg/agent/round.go:162-479`；步上限 `loop.go:408-417`（默认 20）；会话总闸 `engine.go:1043`（`AGENT_MAX_TIMEOUT=5m`）
- **单步超时**：`loop.go:709` `stepCtx = WithTimeout(ctx, l.cfg.StepTimeout)`（30s，所有工具一刀切）
- **瞬态自动重试**：`loop.go:716-721`，`isTransientError`（`engine.go:1156-1168`）匹配 timeout/deadline/connection/EOF → 同一 30s 预算再跑一遍——对生成类工具 = 纯烧时间
- **失败 observation**：`loop.go:733` `{"error":"<截 500 字>"}`，零指引
- **引擎静默覆写**：`loop.go:437-439` `WithDrawEngine` → `drawtools/engine_override.go:9-16 applyForcedEngineArg` 把模型传的 engine 强制改回画布引擎，**不告知模型**——模型按 mermaid 心智写意图、后端拿去生成 drawio，认知分裂
- **安全误杀**：`pkg/agent/safety.go:106-113` 把 4 条注入正则（`safety.go:87-101`）打到**所有工具**序列化参数上；draw 工具参数是自由中文文本，`exec(`/`system(` 等操作系统内容必然误伤（已亲验 step-2 全文命中 `exec(`）
- 生成工具内层：**非流式** `llm.Complete`（`drawio_xml.go:113-123`）；`DEEPSEEK_TIMEOUT=90s`（HTTP client 上限）、`DEEPSEEK_MAX_TOKENS=4000`（`config.go:98-99`，csui.yml:153-154）。带坐标 mxXML 轻松 1500-4000+ token，deepseek ~20-60 tok/s → 单次 30-200s ≫ 30s stepCtx。4000 token 截断 → 半截 XML → 触发修复（输入更长）→ 更易超时，恶性循环
- drawio direct 校验修复：`drawio_xml.go:81-111 completeDrawioXMLWithRepair`（本地结构校验 `ValidateDrawioXML` :139-206；parse 错或重叠告警→回喂修一次）；其余引擎 `source_repair.go:54-86`（真实渲染校验，渲染端不可用 fail-open）

## 三、提示词体系现状（病灶）

- 最终 system prompt = `SkillPromptBuilder` 七段包裹（`skill_prompt.go:10-24`）draw 域 prompt（`service_unified.go:68-87 buildDrawSystemPrompt`）：
  - **output_format 段（`system_prompt.go:204-213`）是代码分析报告模板**（「Markdown 报告+标题层级+改进建议+优先级」），与 draw 的「一两句话解释」直接矛盾
  - skill_guidelines 推荐 `list_packages`、skill_environment 提示 `list_projects`——都不在 draw 14 工具白名单里（误导）
  - `PromptDrawAgentLoop`（`drawtools/prompts.go:68-81`）只有「必须走工具/禁贴源码」契约，**无引擎锁、无工具预算、无失败协议**
  - `skills/draw_agent/SKILL.md` 写了「单轮最多 5 次工具调用」「同一工具失败 2 次必须停手」「不要善意切引擎」——**只挂 legacy RunSkill 路径，统一循环根本不加载**（`engine.go:385-387` vs `service_unified.go`）
- 引擎 skill：非 drawio 引擎 DB 优先（`repository.go:34-46`）→ fallback 硬编码；**drawio 特例无条件用硬编码 `cheatDrawio`（`service.go:175-177`）**；DB 种子 `enginePromptDrawio`（`seed_engine_skills.go:818-833`）却写的是 IR 语义（「不要手写 mxXML/坐标」）——与 direct cheatsheet 语义相反，靠 bypass 掩盖
- 工具描述：一段话密度，无 when-NOT-to-use、无失败语义、无正例反例；`retrieve_diagram_template` 的「优先调用此工具」直接制造无谓首步
- 图谱 8 工具全部必填 `project_id`，draw 会话不带 project → 提示词宣传的「先查事实再画图」是设计上的死路
- seed 机制：`seed_skills.go:97-129 upsertSystemSkill` 每次启动强制刷新 system skill 的 prompt——skill 重写可靠落库

## 四、ir_graphviz 足迹清单（待清除）

后端（grep 实测）：
- `pkg/agent/tools/drawtools/drawio_ir.go`（整文件）+ `drawio_ir_test.go` + `drawio_mode.go`
- `generate_source.go`（模式分支/`ir` 出参）、`modify_source.go`（`current_ir` 参数 + editDrawioIR 路径）、`save_diagram.go`（`ir` 入参及持久化）
- `pkg/runtimeconfig/runtime_config.go:77/125/165/599` + 默认值 :272/:396/:585（`DrawioLayoutMode`）+ `runtime_config_test.go`
- `internal/bootstrap/seed_engine_skills.go`（drawio IR 语义 prompt）
- 测试引用：`drawio_xml_test.go`、`excalidraw_json_test.go`、`source_repair_test.go`、`pkg/api/agent/config_handler_test.go`

前端：`src/lib/agentConfig.ts`（DiagramPatch.drawio_layout_mode）、`openapi/openapi.yaml`、`api-types.gen.ts`（regen）；TACK models 面板如有对应 UI 一并删。

## 五、上下游影响

- `/api/v1/agent/config`（GET/PUT diagram 段）消费方：前端 TACK 配置页、studio capabilities 探测（只读 vision/model，不受影响）
- 库中 runtime_config JSON 可能已存 `drawio_layout_mode` 值——Go json 反序列化对未知字段默认忽略，读取端安全；PUT 端删字段后旧客户端再发送即 400/忽略（验证于 04）
