# 01 需求分析 — 绘图引擎 cheatsheet P0 升级（出图质量第一波）

## 背景
用户裁决 studio 出图质量太低（内容与架构双差）。经 12 个开源仓库调研 + 前后端现状探索，产出《studio出图质量与会话持久化融合方案-20260711.md》（工作区根）。本任务落地其 P0 全部条目。

## 核心事实（现状探索结论）
- 内层生成器（真正写 DSL 的 LLM 调用）用的是 `prompts.go` 硬编码弱版速查：d2/plantuml/graphviz/markmap 各 <12 行，零 few-shot 零布局零配色；外层 loop 用 skills 表的加长版（seed_engine_skills.go），**内外双份语义分叉**（drawio 已单源化，注释明言禁止分叉重演）。
- 内层生成无温度设置（`agent.CompletionRequest` 无 Temperature 字段）。
- modify 提示词只有文字性「最小改动」要求，无 before/after few-shot 锚定。

## 目标
1. 六引擎（mermaid/plantuml/graphviz/d2/markmap/excalidraw）cheatsheet 按七节模板重写升级，融合外部调研精华（禁符号清单、语义配色字典、pitfalls 负面清单、反例→正解、布局指导），并按 drawio 先例**单源化**：升级版放 `drawtools/prompts.go`，seed 引用 `EngineCheatsheet()`，零功能损失（seed 现有机械细节全部吸收进新版）。
2. `PromptCommon` 加【生成前规划】节（plan-first，三问）。
3. modify 提示词加 before/after few-shot。
4. Temperature 字段贯通（agent→generation→providers），drawtools 内层生成/修复设 0.2。

## 非目标
P1（规则级 auto-fix、VLM 视觉质检、错误自然语言化）、P2（自动布局、m2e 路径）、会话持久化（另任务）。

## 验收
- `make gate` 绿（含 seed 单测更新）。
- 部署后 `npm run test:st:smoke`（前端仓）绿。
- 抽测：d2/graphviz/plantuml 各生成 1 张架构图，肉眼确认分层/配色/无语法错（症状级验证）。
