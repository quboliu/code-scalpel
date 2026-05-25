# 方案评审记录

## 文档信息

- Task ID: 202605220423-space-profile-card-design
- 日期: 2026-05-22

## 评审来源

本轮评审尝试了三类来源：

1. Claude Code CLI：连续三次调用均因服务端 `API Error: 529 Overloaded` 未返回有效评审，按用户要求放弃。
2. Gemini CLI：完成只读架构评审，输出了严重问题、中风险和实施建议。
3. 独立只读 agent：完成二次架构评审，重点校验设计与当前代码实现的契约是否一致。

## Gemini 主要反馈

### 已采纳

1. **多语言正文不应塞入 `content_variants`**
   - 原方案把 `profile-card.md` 设计成单个逻辑文件 + `zh/en/bilingual` JSON 正文变体。
   - Gemini 指出这会破坏文件语义：用户编辑中文后英文会过期，保存/下载也会混乱。
   - 已修正为两个物理文件：`profile-card.md` 与 `profile-card.en.md`。

2. **生成不应依赖一次性大 prompt**
   - 原方案用 `generate_profile_card_markdown` 一步生成中英文长文。
   - Gemini 指出大型项目容易触发 token 上限、超时、截断和幻觉。
   - 已修正为 Map-Reduce 工作流：大纲、中文分章节生成、英文结构化翻译、组装、写入。

3. **不需要单独 `publish_overview_profile`**
   - 原方案在写 Space 文件后还有一个发布 Overview 的工具。
   - Gemini 指出这会制造第二份状态和一致性风险。
   - 已删除该步骤，Overview 直接读取 Space profile 文件。

4. **补充 SVG/Markdown 安全净化要求**
   - 已在设计中明确 DOMPurify 或同等级 sanitizer、SVG 白名单和禁止未净化注入。

## 独立 agent 主要反馈

### 已采纳

1. **`space_document` 输出格式未落地**
   - 当前 `Skill.OutputFormat` 只支持 `markdown_report` / `artifact`。
   - 已将 `project_profile_card` 固定为现有 `markdown_report` 输出。
   - Space 文件写入由 `persist_space_file` 工具完成；session report 负责说明生成结果、证据和文件链接。

2. **workflow 变量链路不符合现有 strategy engine**
   - 原修订中使用了 `{{outline_ref}}`。
   - 当前 engine 只支持后续步骤通过 `{{step.<tool_name>}}` 读取前序工具输出。
   - 已将工具参数改为 `{{step.draft_profile_card_outline}}`、`{{step.generate_profile_card_sections}}` 等。

3. **双语文件需要 logical profile group**
   - 两个物理文件不能只是散落的 Space 文件。
   - 已将状态表改为 `project_space_profile_groups`，记录 `zh_item_id`、`en_item_id`、对应 revision、translation status、source job 和 session。

4. **自动生成需要可靠调度语义**
   - 原方案只有“排队”和“生成锁”的概念。
   - 已新增 `project_space_profile_jobs` outbox/job 表，定义幂等键、租约、重试、失败、stuck 状态恢复。

5. **权限、安全、观测需要可测试化**
   - 已新增文件级 `visibility` 字段。
   - 已补充签名 URL 权限绑定、upload-complete checksum 校验、LLM prompt injection 防护、速率限制、病毒扫描建议。
   - 已补充 profile outbox 监控、文档大小和首屏渲染预算观察点。

## 当前设计结论

经评审修订后，方案从“概念完整但部分实现契约不稳”提升为“可拆分实施的 P 级设计”。仍不建议一次性全量实现，应按以下顺序落地：

1. 只读 Space 数据模型和 API。
2. Space 页面与文件预览。
3. Markdown/CSV 编辑和版本。
4. `project_profile_card` 手动生成，写入 `profile-card.md` / `profile-card.en.md`。
5. Overview 默认读取 Space profile 文件。
6. profile outbox 自动触发、租约、重试和恢复。
7. Workbench 运行入口、历史追溯和观测完善。

## 未采纳或暂缓项

暂无明确拒绝项。Gemini 和独立 agent 的关键反馈均已纳入设计。Claude 评审因服务端过载未形成有效意见。
