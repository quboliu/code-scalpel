# 04 部署与验证

task: 202607101216-draw-agent-root-redesign

## 构建 / 单测 / 门禁

- `go build ./...` 绿；`make gate` 全绿（首跑 5 gofmt + 1 staticcheck 被门禁抓住，真修后复跑通过——门禁按设计工作）
- 新增单测全绿：安全分类器类别豁免（正例：draw 意图含 exec()/rm -rf 不拦；反例：execute_cypher 注入仍拦、nil 工具保守扫）、引擎锁显式报错语义（错引擎教学式拒绝 / 漏传补齐 / 同引擎放行 / 非 draw 不干预）、fill 不覆写、DrawPromptBuilder 无分析污染段且通用 builder 不误伤、PromptCommon 围栏协议诚实化、PromptDrawAgentLoop 失败协议/工具预算存在性、cheatDrawio 旗舰段落锁定
- 前端 `npm run check` 绿（lint + typecheck + 610 测试）；openapi 删 diagram 配置后 `gen:api` 重生成（一次误删 DiagramSetSearchMatch required 被 diff 复核抓回）

## 部署

- `docker compose build server && up -d server`（live 栈）；`/ready` healthy
- seed 验证（运行产物）：`skills.draw-engine-drawio` prompt 已刷新为旗舰规格（6637 字，与 cheatDrawio 常量同源）
- DB `runtime_configs.generation.timeout` 90s→**5m0s**（动态 provider HTTP client 上限须 ≥ 240s 生成步预算；compose env 兜底同步 300s）

## 边界矩阵（真实部署栈，SSE 直驱 /api/v1/draw-agent/chat）

| # | 场景 | 结果 |
|---|---|---|
| M1 | **用户案例原话重放**（drawio，含 exec()/fork() 字眼的长意图） | ✅ 不误杀、不查模板、不切引擎；**1 次工具调用**产出 50 cell / 12294 字符合法 mxXML（wellformed、无 geometry 属性错误）；聊天先输出节点统计规划再生成（新 skill §2 生效）。旧行为对照：7 步 6 败 270s 会话失败 |
| M2 | 超长意图（重复展开 >1000 字） | ✅ 48.4s 单次调用，44 cell / 9732 字符合法 XML，无缩水自救 |
| M3 | 空画布 + 简单意图 | ✅ 11.2s，7 cell 合法 XML，无浪费前置步 |
| M4 | drawio cell_patches 确定性直改 | 单测覆盖（applyDrawioCellPatches 既有）+ 工具描述硬约束已上：「样式/文字类必须 patch、禁全量重写」；live 标注驱动路径归入 studio 测试样例库任务 |
| M5 | 模板检索不再浪费首步 | ✅ M1/M2/M3 均未出现 retrieve_diagram_template 调用（描述「何时不用」生效） |
| M6 | mermaid 对照组 | ✅ 11.2s，sequenceDiagram 正确产出，零回退 |
| M7 | 渲染服务停机 fail-open | 既有单测覆盖（source_repair_test）；不在 live 栈演练停容器 |
| M8 | 强传错引擎 | 单测覆盖（TestEnforceEngineLock：教学式报错含【恢复指引】） |
| M9 | /agent/config 无 diagram 段 | ✅ GET 载荷无 diagram 键。⚠️ 发现平台怪癖：**所有**未知 API 路径返回 HTTP 200 + body "404 page not found"（NoRoute 与某中间件状态码互相踩），与本任务无关，登记待办 |

## 观察点

- 生成工具失败率/时长：`AgentToolCallsTotal{tool="generate_diagram_source"}`、`AgentToolCallDuration`
- 会话表 `total_tool_errors`；draw 会话超时应≈消失（步预算 240s + 会话 10m + 无双倍烧钱重试）
