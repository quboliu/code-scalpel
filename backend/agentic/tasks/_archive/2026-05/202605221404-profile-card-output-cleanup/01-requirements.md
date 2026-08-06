# 需求分析

## 文档信息

- Task ID: `202605221404-profile-card-output-cleanup`
- 日期: 2026-05-22
- 任务级别: A 级

## 需求背景

用户指出当前项目的 `profile-card.md` 文件正文中出现了对话式前缀，例如“好的，遵照您的指示，以下是根据提供的分析数据生成的深度画像文章。”。这类内容不是正式项目画像文档的一部分，会降低 Profile Card 的专业性，也说明生成链路缺少落库前的输出治理。

运行环境查询确认，项目 `d90cc154-53cc-4693-809b-94d201f26af0` 的 `profile-card.md` 和 `profile-card.en.md` 当前版本都包含类似前缀。

## 目标

1. 优化 Profile Card 生成流程的系统提示词，明确要求只输出 Markdown 正文。
2. 增加持久化前的后处理逻辑，删除开头的对话式前缀、执行说明和包裹全文的 Markdown 代码围栏。
3. 修复英文版生成链路，确保 `output_language=en` 能进入最终 synthesis system prompt，避免 `profile-card.en.md` 输出中文正文。
4. 增加持久化前校验：结果必须是标准 Markdown 文档，英文版若明显包含中文正文则不得落库。
5. 保证 Agent session result 与 Space 中持久化的 Profile Card 内容一致。
6. 补充回归测试，覆盖用户指出的中文前缀、常见英文前缀和英文版中文正文问题。
7. 清理当前目标项目已生成的 `profile-card.md` / `profile-card.en.md`，让线上页面不再展示该类前缀，并让英文版恢复为英文文档。

## 非目标

1. 不重写 Profile Card 的章节结构和内容深度策略。
2. 不改变 Profile Card 的触发、任务状态、队列和可观测性机制。
3. 不修改数据库表结构和 API 公开契约。
4. 不引入新的 LLM 模型或外部服务。

## 输入输出

- 输入：LLM synthesis 返回的 Profile Card Markdown 原文。
- 输出：适合直接保存为 `profile-card.md` 或 `profile-card.en.md` 的 Markdown 正文，正文开头应为项目标题或正式内容，不包含对话式前缀。

## 影响范围

- Profile Card 内置 skill 的提示词。
- Agent synthesis 完成后的 Profile Card 专用后处理。
- Space 文件持久化内容和 Agent session result。
- 当前已生成 Profile Card 的一次性内容修正。

## 约束条件

1. 必须先分析、设计，再实施。
2. 修复应限定在 Profile Card 链路，避免影响其他报告型 skill。
3. 后处理必须保守，不能删除正文中的合法段落。
4. 所有落盘文档使用中文。

## 风险点

1. 过度清洗可能误删合法引言。
2. 仅改提示词不能保证 LLM 始终遵守，因此必须有代码级兜底和持久化前门禁。
3. 如果英文版生成两次仍然输出中文，系统应失败并保留旧版本，而不是写入错误语言的 `profile-card.en.md`。
4. 当前线上已有坏内容，代码修复不会自动改写既有 revision，需要单独修正或重新生成。

## 验收标准

1. 针对“好的，遵照您的指示...”和“好的，这是根据您提供的分析数据...”的测试通过。
2. 新生成的 Profile Card 落库前会剥离开头的对话式前缀。
3. 英文任务的最终合成提示词明确要求英文输出，且英文版中文正文会被校验拒绝。
4. 当前目标项目的 `profile-card.md` / `profile-card.en.md` 当前版本不再包含该类前缀，英文版内容为英文文档。
5. Go 单元测试通过。
6. 服务重新部署后，页面读取的是清理后的内容。
