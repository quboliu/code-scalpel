# 03 方案设计

## 候选方案
- A：只改 seed 加长版（内层生成器继续用弱版）——否决，内层才是真正写 DSL 的调用。
- B：seed 与硬编码各自升级——否决，drawio 注释明言双份必然分叉。
- **C（采用）：按 drawio 先例单源化**——升级版 cheatsheet 全部落 `prompts.go` 常量，seed 六引擎全改 `Prompt: drawtools.EngineCheatsheet("<engine>")`，删除 enginePrompt* 本地常量。

## 七节 cheatsheet 模板（六引擎统一）
1. 选型/文档边界（首行/图类型决定规则）
2. 核心语法 + 完整 few-shot（吸收 seed 现有全部示例，零功能损失）
3. 布局指导（方向选择规则：架构图 LR、流程图 TD；分层/容器；间距参数）
4. 语义配色字典（统一角色→色：蓝=核心流程、橙=决策、绿=起止/成功、红=错误告警、黄=数据存储、紫=外部系统、灰=辅助；hex 按引擎原生色板取值，excalidraw 用官方调色板）
5. 负面清单 pitfalls（该引擎 LLM 高频错误，每条一行；mermaid 含禁符号清单+双引号包裹规则、sequence participant 先声明+块配对、classDiagram 禁嵌套类、subgraph 与节点禁同名）
6. 反例→正解对照（2-4 组）
7. 能力边界（保留 seed 现有）

内容纪律：新常量内不出现代码围栏与反引号（避免教坏输出协议 + 避免 Go raw string 拼接）；示例用缩进块呈现。

## 其它三处改动
- `PromptCommon` 加【生成前规划】：动笔前默想三问（图类型选对没 / 分几层怎么分组 / 主流向是什么，避免回绕交叉）。
- `modify_source.go:147-150` system 追加微型 before/after few-shot（改一处标签、其余含空白逐字保留）。
- Temperature 贯通：`agent.CompletionRequest` + `generation.CompletionRequest` 加 `Temperature float64`（0=provider 默认，向后兼容）；`agent_llm_adapter` 透传；deepseek/openai_compatible/anthropic 的 Complete 在 >0 时设置；`runtimeconfig.DynamicCompletionProvider.Complete` 透传；drawtools 四个内层调用点（source_repair/drawio_xml/excalidraw_json/explain_diagram 前三个）设 0.2。

## 兼容与回滚
- 纯 prompt 内容 + 可选字段，无 schema/接口变更；seed 启动 upsert 自动覆盖旧 prompt。
- 回滚：git revert + 重启（seed 会把旧 prompt 刷回）。

## 验证
`make gate` → 部署 → 前端 `test:st:smoke` → d2/graphviz/plantuml 各抽测 1 张架构图（症状级）。
