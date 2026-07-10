# 01 需求分析 — Draw Agent 根治性重设计

task: 202607101216-draw-agent-root-redesign
级别：**P**（涉及 agent 公共执行层 pkg/agent、运行时配置公共接口、种子 skill）

## 背景

用户在 studio 的 drawio 画布上发起「生成 Linux 进程线程架构图」，draw-agent 表现灾难性：查模板落空 → 生成被安全过滤器误杀 → 缩短意图重试两次均 60s 超时 → 擅自切换 mermaid 引擎 → 再超时 → 提出「分两步走」→ 270s 会话超时失败（运行产物：`agent_sessions` `aa1f9a90-8f1d-4740-8031-85fc8e525c60`，7 步 6 败）。

用户裁决（2026-07-10）：
1. **ir_graphviz 模式全部铲除**。drawio 的产品价值就是自由交互布局；用 Graphviz 定死布局等于自废武功。不允许该模式再干扰 drawio 生成路径的任何判断。
2. **drawio 生成只有一条路**：direct 模式，把 skill / prompt 工程做到 Codex / Claude Code / OpenCode 工具指令的密度——工具使用的方方面面、正例反例，详详细细、专业严谨。不搞投机取巧。
3. **先正根，再测新架构的完整覆盖，最后才回头看案例**。不在错误设计上修坏果子。

## 目标

1. draw-agent 的提示词体系（系统提示词、引擎 skill、工具描述、失败 observation）整体重写到工业级密度，硬边界明确：引擎锁定、工具预算、失败协议。
2. 执行层与提示词承诺一致（诚实化）：生成类工具拿到与任务物理耗时匹配的时间/token 预算；不再有静默改写模型入参、不再有对生成类工具的无意义自动重试、不再有对内容文本的注入误杀。
3. ir_graphviz 及其全部配置面（运行时配置、API、前端设置、种子 skill、测试）零残留清除。
4. 新设计交付后做**完整覆盖测试**（单测 + 部署后边界矩阵），而非仅回归用户案例。

## 非目标（另立任务）

- studio 前端边界修复（流中断/陈旧闭包/格式校验门等，见取证报告「包 B」）
- studio-edit 标注编辑管线加固（「包 C」）
- 除 drawio 外其余 6 引擎 skill 的同密度重写（本轮结构对齐、drawio 打透作旗舰样板）

## 用户故事

- 我在 drawio 画布让 AI 生成复杂架构图：意图里出现 exec()/system() 等系统调用字眼不会被安全过滤器击落；生成有足够时间预算完成；agent 全程只用 drawio 引擎；失败时得到诚实、可执行的解释而不是乱自救。
- 我在 TACK 配置页不再看到 drawio 布局模式开关（该概念已不存在）。

## 输入输出 / 影响范围

- 改动面：`pkg/agent`（safety / loop / prompt builder）、`pkg/agent/tools/drawtools`（IR 删除、工具描述、超时/重试语义、失败协议）、`pkg/api/drawchat`（系统提示词拼装、drawio skill 加载）、`pkg/runtimeconfig`（DrawioLayoutMode 删除）、`internal/bootstrap/seed_engine_skills.go`（drawio skill 重写）、`deployments/*.yml`（LLM 超时/输出上限）、前端 `agentConfig.ts` + openapi（配置字段删除）。
- 兼容性：`drawio_layout_mode` 属公共运行时配置字段，删除即 API 变更（P 级）；数据库中已存的 runtime_config JSON 若含该字段，读取端必须容忍未知字段（JSON 反序列化默认忽略，需验证）。

## 约束

- 零功能损失：direct 模式生成/修改/校验/修复链保留并强化；excalidraw/其余引擎行为不回退。
- 凭证纪律、fail-closed 测试纪律、commit 规范照旧。

## 风险

- 提示词重写引起行为漂移 → 用边界矩阵 + 用户案例重放兜底。
- 删除公共配置字段 → 见 03 的回滚与灰度节。
- 超时预算放宽 → 会话最长耗时上升（需同步调整会话总闸与前端预期）。

## 验收标准

1. `grep -ri 'ir_graphviz\|drawio_ir\|DrawioLayoutMode\|drawio_layout_mode\|current_ir'` 在两仓源码零命中（历史文档除外）。
2. 单测覆盖：安全分类器对内容工具免注入扫描、引擎锁显式报错、draw 提示词无代码分析污染段、生成类工具不做瞬态自动重试且享受独立超时。
3. 部署后重放用户案例（原话意图，含 exec() 字眼）：不被误杀、不换引擎、单次生成在预算内产出合法 mxXML 上画布。
4. 边界矩阵（03 定义）全绿。
5. `make gate` 绿；两仓 commit + push。
