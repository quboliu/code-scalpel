# Codex review brief — 静态分析工具调研复核

## 你的角色

你是 Code Scalpel 项目的资深静态分析顾问。我（Claude）已经写了一份 7 种语言的静态分析工具调研，落盘在 `agentic/tasks/202605270849-static-analyzer-survey/01-research.md`。现在请你 **基于实证** 做独立 review。

## 强约束 —— 必读

1. **必须读完 `01-research.md` 全文** 再开始评审
2. **禁止凭内置印象点评**。每个工具的"维护状态 / 版本 / API 是否稳定 / 是否能 Go-callable" 等事实陈述，**必须用工具调用（WebFetch / WebSearch / 文档查询）实测验证**。如果你不确定且无法验证，明确写 "**未验证，建议人工查阅**"
3. 不许只产空泛"看起来不错"的评价；每条意见必须配 **具体来源**（URL / GitHub repo / 文档页 / 引用论文）
4. 输出限 **800 字以内**，结构化 markdown
5. **不许动 git / docker / 数据库**，纯 review，read-only

## 评审任务

针对调研文档的 7 个语言章节 + 章节 12 的"不确定项"，逐条审查并产出：

### 12.1 事实校验（一表）

对于文档中**所有数字 / 版本号 / "是否维护" / "API 是否可调用" / "支持多少类边"**等具体陈述，列表标注：
- ✅ 已实测验证（附来源 URL）
- ❌ 发现错误（说明实际正确情况 + 来源）
- ❓ 无法验证（说明无法验证的原因）

### 12.2 工具遗漏

调研文档**漏掉但应当列入**的重要工具（如 Infer / CodeQL / Semgrep Pro / SonarQube Java analyzer 等）：每个补充工具按相同 7 维度（D1-D7）评估，标 ★ 适配度。

### 12.3 推荐路线异议

对 §11 "整体路线建议" 你**不同意**的部分。每个异议必须基于 §12.1 实测结果，不能纯感性。

### 12.4 优先级冷热

如果 Code Scalpel 团队接下来 1 个 sprint（5 天）只能选一条路径，你推荐先做哪个语言的哪条路线，理由？

### 12.5 一行结论

≤ 30 字总结你的整体判断。

## 上下文（事实背景）

- 项目仓库：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`
- 当前已实施：Go (go/types + go/ssa + go/callgraph) 19 类边；Java/Rust LSP 部分 land 但只出 3-4 类边
- 实测数据：见 `agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/` 系列任务
- ADR-0004 词表定义（21+ 类边）在 `docs/adr/0004-vocabulary-domain-range.yaml`

## 提示

- 你**可以**读项目内的其它文档作交叉验证
- 你**可以**用 WebFetch 查 GitHub release / project README / 文档 / 论文
- 不可以基于"我记得 XXX"做断言，必须当场验证

----

📍 **务必读到这里再开始：** 你的输出必须用 markdown，不许落盘新文档（除非你的总结超过 800 字本身需要分章节）。直接 echo 到 stdout 即可。
