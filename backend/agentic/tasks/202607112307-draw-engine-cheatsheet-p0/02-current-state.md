# 02 现状分析

## 提示词双份分叉现状
- 硬编码：`pkg/agent/tools/drawtools/prompts.go:147-303`（cheatMermaid 65 行 / cheatPlantuml 12 行 / cheatGraphviz 8 行 / cheatD2 9 行 / cheatMarkmap 14 行 / cheatExcalidraw 35 行）+ cheatDrawio（305-449，145 行规格书，一等公民）。
- 表化 seed：`internal/bootstrap/seed_engine_skills.go:168-879` 六引擎加长版（含 linkStyle/skinparam/splines=ortho/D2 容器/excalidraw 官方色板等机械细节）；drawio 例外——`Prompt: drawtools.EngineCheatsheet("drawio")` 直接引用硬编码（:136-143 注释：seed 与 fallback 各写一份必然语义分叉，禁止重演）。
- seed 刷新：`seed_skills.go:103-112` 启动时按 slug upsert 且覆盖 prompt——改常量 + 重启即生效。
- 消费链路：外层 system prompt 表优先、硬编码 fallback（`drawchat/service.go:172-182`）；**内层生成器恒用硬编码**（`generate_source.go` / `modify_source.go:147-150` / `source_repair.go` 经 `PromptCommon + EngineCheatsheet(engine)`）。

## 温度链路现状
`agent.CompletionRequest`（types.go:39-48）与 `generation.CompletionRequest`（provider.go:12-18）均无 Temperature；三 provider（deepseek/openai_compatible/anthropic）的 Complete 不设温度；adapter 映射点 `pkg/api/agent_llm_adapter.go:33-40`；动态解析 `runtimeconfig/provider.go:32`。仅 studio/edit 通道（ChatCompletionRequest 路）有 0.2。

## 单测现状
`seed_engine_skills_test.go`：断言 7 个 skill、slug/config 一致、target_type/namespace——**未断言 prompt 内容**，单源化改造不破坏既有断言，但需防 Prompt 为空（补断言 non-empty）。

## 外部调研依据
见《studio出图质量与会话持久化融合方案-20260711.md》§1.2/§1.3 与 `参考仓库/` 12 仓（关键：flowchartai 禁符号清单、vscode-mermAId 分图类型补丁、flowchart-fun pitfalls、swark 防同名环、next-ai-draw-io 边路由与语义色板、drawio 官方 update 保 id）。
