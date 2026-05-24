# 设计简报（共享上下文）

- Task ID: 202605240059-draw-agent-codegen-discipline
- 日期：2026-05-24
- 目的：claude 与 codex 各自基于本简报独立出方案，最后由 claude 合并、claude 亲自实施

## 任务一句话

深度优化 Draw 模块 Agent 生成代码的纪律，确保 LLM 不再生成"看似合理但引擎无法解析"的 source（如 mermaid 引擎下生成 SQL DDL 而非 erDiagram）。

## 触发场景（用户截图）

- 用户：「生成 mysql 的架构」（引擎选了 mermaid）
- Agent 生成代码（681 字符）
- 用户点「重新生成」（实际按钮 dead，无 onClick）
- Mermaid parse error：`Parse error on line 3: ... TABLE users ( int id ----^ Expecting 'BLOCK_STOP'...`
- 根因：LLM 生成了 SQL DDL `CREATE TABLE users (int id ...)`，mermaid 不认；正确应该用 `erDiagram` 语法

## 现状关键事实（Explore 摸底）

### 链路

```
AIChat.send → useDrawAgentChat.fetch POST /api/v1/draw-agent/chat
  → pkg/api/drawchat/service.go Run()
  → systemPrompt = drawtools.PromptCommon + drawtools.EngineCheatsheet(engine)
  → DeepSeek Complete（单次，非流式，无 ReAct）
  → splitSourceAndProse() regex 提取 fenced block
  → SSE 推回 source.delta + source.final
  → onSourceDelta(source, final=true) → setSource() → mermaid.render() → 失败
```

### 三个致命缺陷

| # | 缺陷 | 证据 |
|---|---|---|
| C1 | 后端 cheatsheet 薄弱 | `pkg/agent/tools/drawtools/prompts.go` `cheatMermaid` 只列 `erDiagram` 名字，无示例、无"禁 SQL"警告 |
| C2 | 零校验关口 | LLM 输出 source 直送 `setSource()`；`adapter.validate()` 只用于 Monaco 编辑器 |
| C3 | 零反馈闭环 | mermaid 渲染 error 仅在 PreviewPanel UI 显示；重新生成按钮 dead（无 onClick） |

### 已有但未用的资产

- 前端 `web/app/src/app/(dashboard)/workbench/draw/lib/engines/prompts.ts` —— 精细提示词，但后端不用
- 前端 `templates.ts` 里有正确的 `erDiagram` 示例代码，但 cheatsheet 没引用
- 各引擎 adapter 有 `validate()` 方法，但 Agent 链路不调

## 决断基线

1. 不动 LLM provider（仍是 DeepSeek）
2. 不动 SSE 协议格式
3. 不引入新依赖
4. 修复点全部在 `pkg/api/drawchat/` + `pkg/agent/tools/drawtools/` + 前端 `useDrawAgentChat.ts` / `AIChat.tsx`
5. 必须可发布、可回滚
6. **claude 亲自实施**（不派 codex 实施代码，仅讨论方案）
7. Mermaid 是主优化目标（截图触发点）；plantuml / d2 / graphviz 可借力同一框架但本任务先 mermaid + ER 场景兜稳

## 需要你独立给出方案的内容

请按以下章节回答（800-1500 字范围）：

### 1. 提示词层加固（Layer 1）

- `cheatMermaid` 怎么改？是只补 erDiagram 完整示例，还是把所有图类型都补示例？
- 在 `PromptCommon` 加哪些 negative constraints？（"禁止 SQL DDL"、"禁止 markdown fence" 等）
- 是否要给每种引擎做"反例库"（"看到 X 想到 Y 时，请回到 Z 语法"）

### 2. 校验关口（Layer 2）

- 在哪一层加校验：后端 Service.Run() 拿到 LLM 输出后？还是前端 setSource() 前？
- 校验用什么手段：
  - A. 后端 invoke mermaid parser（需要 Node.js subprocess 或 mermaid Go binding——后者不存在）
  - B. 后端 regex 启发式（如 mermaid 必须以 `flowchart|sequenceDiagram|...|erDiagram` 开头；检测 SQL DDL 关键字 `CREATE TABLE` / `ALTER TABLE` 直接 reject）
  - C. 前端 validate (调用 mermaid.parse) 后才 setSource
  - D. 后端 + 前端双重
- 校验失败如何处理：
  - 直接报错给用户？
  - 自动重试 1 次（把错误信息作为补充消息）？
  - 静默 fix-up（如把 ```sql 替换为 erDiagram）？

### 3. 反馈闭环（Layer 3）

- 重新生成按钮 onClick 实装：传"上次失败的 source + 错误信息"做修复 prompt？
- 渲染失败时是否自动触发一轮"AI 自动修复"？还是等用户点重新生成？
- 失败/修复状态在 AIChat 的消息流如何展示

### 4. 用户引擎指定（Layer 4，建议放 PR2）

- 是否让用户可在消息里 `@erDiagram` / `@flowchart` 强制 Agent 用某子类型？
- 工程量 / 收益评估

### 5. 拆 PR 与实施顺序

- 建议拆几个 PR？每个 PR 范围？
- claude 亲自实施时的 commit 粒度

### 6. 验证策略

- 单测：哪些函数最该补单测（cheatsheet 内容稳定、splitSourceAndProse、校验函数）
- 端到端：怎么测"生成 mysql 架构 → 必须用 erDiagram"
- 浏览器症状级：哪些 case 必须用户实测

### 7. 最大风险与替代

- 一句话给出最大风险
- 是否有比"加 prompt + validate + retry"更稳妥的路径

---

请在不参考 claude 方案的前提下独立给出。
