# Code review 任务：v1.1 P0 X2+X3 - Agent graph-first + Eval harness

你是独立的资深 reviewer。请评审以下 v1.1 P0 实施改动。Codex 已经评审过两轮，请你**独立给出意见**。

## 背景

Code Scalpel v1.1 P0 两条 agent 主线：
- **X2 / P0.3**：在 system prompt 里加 "graph-first" 段，提示 agent 优先用 Neo4j MCP 工具（list_packages / search_entities / get_callers 等），而不是反复 grep 源码。注意：是 **graph-first** 不是 **graph-only**，仍保留 file 工具作逃生口。
- **X3 / P0.4a**：A/B benchmark harness（不是 per-PR 跑，是 nightly/手动触发），用于量化"加了某 feature 后 token / accuracy / 关键词命中率"的变化。

## 要 review 的文件

请用文件读取工具读这些文件（仓库根目录 `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`）：

### X2（Agent graph-first prompt，~270 行）
1. `pkg/agent/prompts/graph_first.md`（新，约 80 行）—— graph-first prompt 全文
2. `pkg/agent/system_prompt.go`（改，+46/-11）—— SectionGraphFirst 段 + `//go:embed prompts/graph_first.md` 加载（注意：用 `_ "embed"` blank import，因为只用 `string` 类型）
3. `pkg/agent/system_prompt_test.go`（改，+79 行）—— 段顺序 + 加载测试

### X3（Agent eval harness，~1035 行）
4. `scripts/agent-eval/README.md`（110 行）—— 用途 + 用法 + 何时不跑
5. `scripts/agent-eval/fixtures.yaml`（81 行）—— 3 fixture × 3 问题
6. `scripts/agent-eval/run.sh`（604 行）—— A/B 跑 + ENV 切 provider
7. `scripts/agent-eval/compare.py`（207 行）—— 中位数 + p95 + 关键词命中率
8. `scripts/agent-eval/test/smoke-test.sh`（33 行）—— mock 模式 smoke

## 评审要求

### 必查（blocker 候选）
1. **graph_first.md prompt 内容质量**：
   - 列的 MCP 工具名是否是真实存在的（看 `pkg/mcp/server.go` 注册的工具）
   - 是否真正引导 agent 用 graph 而不是变成 prompt-bloat
   - 是否保留逃生口（"图谱 stale 时"的 fallback 说明）
2. **run.sh 健壮性**：604 行 bash 是大头，是否有 SC2086 / 未 quote 变量 / set -euo pipefail 等
3. **compare.py 统计正确性**：中位数 / p95 计算方式是否正确？是否处理空集？
4. **fixtures.yaml 选型**：3 个固定项目（gin / spring-boot-demo / express）是否真实代表 CS 的目标场景？问题设计是否能区分 with-feature vs baseline？
5. **system_prompt.go 段顺序**：SectionGraphFirst 插的位置是否对（既在 Identity / Workflow 之后让 agent 知道上下文，又在 ToolUsage 之前让它影响工具选择）

### 应查（nit）
- 测试覆盖（smoke-test 是否真覆盖到 compare）
- 错误处理（run.sh 单次 LLM call 失败的重试 / 跳过策略）
- 是否容易被复用（fixtures 加新一个项目要改几个文件）
- 文档准确性（README 说"不卡每 PR"的理由是否充分）

### 不查
- 是否符合 v1.1 指导书大方向（已对齐）
- benchmark 的 statistical 严谨性（不是学术工具）

## 输出格式

```markdown
## Agy r3 review · 段 2 X2+X3（Agent prompt + Eval harness）

### 总体评级
[Production ready / Approve with notes / Needs revision before kickoff]

### Blocker（kickoff 前必修）
1. [文件:行号] 问题描述 + 建议修法
...

### Nit（建议但非阻塞）
1. ...

### 与 Codex 的差异
（如有独立见解明确指出）
```

请独立、严格、不绕弯。