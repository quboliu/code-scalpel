# Codex v2 review brief — polyglot worker 视角的工具调研复核

## 你的角色

你是 Code Scalpel 资深架构顾问。Claude 在你的 v1 review（`02-codex-review.md`）基础上写了 v2 调研：

- `03-research-v2.md` — 调整为"polyglot worker"视角（worker 可以是任何语言，输出 IR proto）
- `04-architecture-tradeoff.md` — 详细量化 A(现状) / B(polyglot) / C(Joern) 三种架构的工程成本

请基于 **实证** 做 v2 review。

## 强约束

1. **必须先读完 `03-research-v2.md` + `04-architecture-tradeoff.md`** 再开始
2. **禁止凭印象点评**。对所有"事实陈述"（版本号 / license / 是否支持 X 语言 / 性能数据 / 镜像体积），必须用 WebFetch / WebSearch 验证。如不能验证写 "**未验证**"
3. 每个意见配 **来源 URL / 论文 / 文档页**
4. 输出 ≤ **1000 字** 结构化 markdown
5. **不许动 git / docker / 数据库** —— 纯 review

## 评审项

### R1: v1 → v2 修订的正确性

v2 §"v1 → v2 关键事实纠错"表里的每一项，你的 v1 review 是否同意？v2 是否遗漏了你 v1 提到的其它 ❌ 项？

### R2: 工具补充的完整性

v2 第 2-10 章对 Joern / SootUp / CodeQL / WALA / Spoon 等新补工具的描述，**事实是否准确**？尤其：
- Joern 的 export 格式（neo4jcsv / graphml / graphson / dot）
- CodeQL 的 license 限制（GHAS / 私有代码）
- SootUp 的 Java 21 全特性支持（lambda / record / sealed class / virtual threads）
- ra_ap_* crates 哪几个真稳定（验证 crates.io 最新版本）

### R3: polyglot worker 路线评估

`04-architecture-tradeoff.md` 第 5 章推荐方案 B (polyglot worker)。你**同意**还是**反对**？基于第 2 章 trade-off 表的哪些数字？

如有反对意见，提出更优方案（可以是 A/B/C 的不同组合）。

### R4: v1.3 sprint 时间表（v2 §12.3 + §04 §5）

10 周计划是否合理？哪几周节点过于乐观？哪些项可以并行做？

### R5: 工具遗漏（再补一轮）

v2 列了 Joern/SootUp/CodeQL/WALA/Spoon/Infer/SonarJava。还有什么遗漏？尤其考虑：
- 学术工具（如 Doop, Petablox, Wala 的 spinoff）
- 商业但有 free tier（Snyk Code, Semmle Pro, SonarCloud free）
- 新兴工具（Stack Graphs / tree-sitter scope queries / Glean / Kythe）

### R6: 一行结论

≤ 30 字，作为 v2 调研的最终判断。

## 上下文

- 仓库根：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`
- v1 调研：`agentic/tasks/202605270849-static-analyzer-survey/01-research.md`
- v1 review：`agentic/tasks/202605270849-static-analyzer-survey/02-codex-review.md`
- v2 调研：`agentic/tasks/202605270849-static-analyzer-survey/03-research-v2.md`
- v2 架构：`agentic/tasks/202605270849-static-analyzer-survey/04-architecture-tradeoff.md`
- 当前 v1.2.1 状态：worker-java-runtime / worker-rust-runtime 已独立镜像（含 jdt.ls + rust-analyzer），但走 LSP 协议；走 Joern/SootUp 等需要 v1.3 sprint

提示：你可以 read 仓库内其它文档作交叉验证，但 read-only。
