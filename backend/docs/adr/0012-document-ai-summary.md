---
status: accepted
---

# 文档 AI 摘要：存储与生成策略（Document AI Summary）

## 决策

为每篇 Document 引入一份 **AI 生成的 2-3 句文章摘要**（canonical 词「文档摘要 / AI 摘要」见 `CONTEXT.md`），用于选源模态、卡片、列表里快速判断"这篇讲什么、值不值得作蒸馏样本"。具体策略：

1. **存储 = `documents.attachments["summary"]`**——作为继 `structure` / `format` / `reasoning` 之后的**第四项 AI 衍生物**，住进已有的 `attachments` JSONB blob。**不新增列、不做 migration**。同时在 attachments 里记录该摘要对应的**源 标题+markdown 哈希**（`summary_source_hash`），用于门控重生成（标题进 prompt，故也进哈希）。
   - **并发写约束（硬性）**：`attachments` 已有多个写者（`structure`/`format`/`reasoning` 抽取 + `summary`）。所有派生物写入**必须用 key-level 原子合并**（Postgres `attachments || $patch::jsonb` 单语句，行锁内串行），**禁止 Go 端 read-modify-write 整 blob 回写**——否则并发写会互相覆盖、丢失已有键（评审 P0）。`writeDocumentSummary` 与 `RunExtraction` 均遵此约束。
   - **写回新鲜度（硬性）**：异步生成期间源内容可能已变，写回前必须重确认当前 标题+markdown 哈希仍等于生成时哈希，不符则丢弃本次陈旧摘要；展示侧（`documentDisplaySummary`）也只在哈希 fresh 时用 AI 摘要，否则降级首段（评审 P1）。
2. **生成 = 后台异步，两个触发点**：
   - **保存触发**：文档创建/更新写路径上，若 markdown 内容哈希相对上次摘要的 `summary_source_hash` **发生变化**，则起后台 goroutine 生成。**仅 markdown 变化才触发**——改标题、改标签不烧 LLM。
   - **预览懒触发**：选源模态预览一篇**尚无摘要**的文档时，后台入队生成（覆盖存量老文档，随被看逐步补齐）。
3. **保存永不被 LLM 阻塞或连累**：保存立即返回；LLM 调用在后台进行，失败不写脏数据、不影响保存成功、下次触发重试。
4. **UI 优雅降级**：摘要未生成时，前端回落到当前的正文首段截断（`documentCatalogueSummary`，`distill.go`）；摘要生成并写回后替换为 AI 摘要。读取方必须容忍 `attachments["summary"]` 缺失。

## 为什么

- **`attachments` 已是 AI 衍生物的家**：三项抽取就住这里，摘要是第四项，语义一致且**免 migration**（落 DB 结构变更的成本和锁死风险都规避）。
- **后台异步而非同步阻塞**：markdown 是文章真源（ADR 0008），保存必须可靠、快。把秒级且可能失败的 LLM 调用塞进保存路径，会拖慢保存、并让 LLM 故障连累"存不下文章"——不可接受。
- **双触发覆盖全集**：保存触发管新增/编辑产生的新内容；预览懒触发管存量老文档（它们短期不会被重新保存）。二者都异步 + 缓存 + 降级，存量随"被看"逐步补齐，**无需启动期批量 job**（避免冷启动打一批 LLM + 限速调度复杂度）。
- **哈希门控**：避免改标题/标签等非正文动作也触发 LLM，控成本。

## 考虑过的替代方案

- **同步阻塞保存**：否。每次保存变慢，LLM 挂掉则文档存不下，违背"markdown 真源、保存可靠"。
- **纯预览懒取、无保存触发**：否。新文档在首次被预览前无摘要，且摘要永远滞后于内容、强依赖"被看"。
- **启动期批量预计算**：否。server 启动打一批 LLM、需限速防调爆、冷启动慢；存量大时尤甚。
- **新增专用列 `ai_summary`**：本轮否。`attachments` 已够用且免 migration。**逃生窗口**：若日后需要在列表 SQL 层按摘要排序/全文检索，再升级为 typed 列（属加法式演进）。

## 后果

- 写路径引入后台 goroutine + 在 attachments 里维护 `summary` + `summary_source_hash` 两个键。
- `attachments` blob 再增键；所有读取方（选源 API、卡片、列表、预览）须按"缺失即降级"处理。
- LLM 成本随保存/被看增长，受哈希门控约束；蒸馏选材的 LLM 成本不受影响（选材读目录摘要，正好复用本摘要）。
- 选源模态、卡片、列表的 row 副标题可统一优先读 `attachments["summary"]`、降级首段。
