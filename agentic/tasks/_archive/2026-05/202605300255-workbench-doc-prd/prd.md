# PRD：Workbench Doc 跨项目创作工作台

task: 202605300255-workbench-doc-prd

## 问题陈述

用户需要一个能围绕多个项目、文档模板、图表模板和 agent 能力进行创作的工作台。现有 `/doc-collections` 已经负责跨项目文档资产管理，`/diagram-sets` 已经负责图表模板与图表资产管理，`/codesets/:id/space` 已经负责单项目文件资产管理。因此 `/workbench/doc` 不能再做一个重复的管理页，也不能只是单项目 Space 的包装。

真正的问题是：用户缺少一个 prompt-first 的跨项目创作环境，可以在其中描述目标、选择或后续自动发现项目事实来源、套用文档模板和图表模板、让 agent 生成或修改文档、透明查看证据和过程、以可审查 proposal 的方式接受变更，并把结果沉淀为全局文档草稿和可复用资产。

## 方案

`/workbench/doc` 将成为跨项目创作工作台。它以三栏工作区呈现：

- 左栏：计划、来源、模板、引用、版本、建议。
- 中间：Live Markdown 文档画布。
- 右栏：对话和过程。

用户可以从两种方式开始：

- Prompt-first：先输入创作目标，系统生成结构化创作计划，用户确认后创建正式文档。
- Manual-first：直接在中间 Live 画布写标题或正文，系统立即创建创作草稿。

所有正式文档默认进入系统 collection：`创作草稿` / `Creation Drafts` / `creation-drafts`。`/doc-collections` 继续负责资产管理和归档，`/workbench/doc` 负责创作流程。

Agent 修改不直接覆盖正文。系统统一使用 proposal pipeline：

```text
agent 生成 document_change_proposal
  -> 校验 base revision
  -> 确认模式等待用户接受/拒绝
  -> 自动应用模式立即接受
  -> 应用 patch
  -> 创建 document_revision
  -> 更新当前文档
```

文档模板作为一等版本化模型存在，区别于普通 `documents`。Tack 中的技能按 namespace 治理，Doc 工作台默认只使用 `doc` namespace 和 allowlisted `common` namespace skill。

MVP 先交付最小可用闭环：Workbench Doc 工作台、创作草稿、Live 编辑、结构化计划、系统模板只读选择、proposal 接受/拒绝、revision、doc skill namespace 和 Tack 展示。自动发现项目、联网搜索、Draw 联动、发布到 Space、协同编辑、模板管理页、preset 后置。

## 用户故事

1. 作为用户，我想打开 `/workbench/doc` 后直接看到可创作的工作区，以便马上开始写文档。
2. 作为用户，我想在右栏输入创作目标，以便让 agent 帮我规划文档。
3. 作为用户，我想不选择项目也能创建普通文档，以便写通用设计稿、会议纪要或模板草案。
4. 作为用户，我想手动选择多个项目作为来源，以便生成跨项目对比、迁移、架构说明。
5. 作为用户，我想先看到结构化创作计划，以便确认目标、来源、模板和应用模式。
6. 作为用户，我想编辑创作计划的结构化字段，以便修正 agent 的理解。
7. 作为高级用户，我想查看计划 JSON，以便调试复杂创作计划。
8. 作为用户，我想选择一个文档模板版本，以便控制文档结构和格式。
9. 作为用户，我想不选择模板也能生成，以便快速起草。
10. 作为用户，我想看到 agent 为什么推荐某个模板，以便判断是否采用。
11. 作为用户，我想在中间画布直接手写正文，以便不依赖 agent 也能开始创作。
12. 作为用户，我想手写时自动创建草稿，以便内容不会丢失。
13. 作为用户，我想默认使用 Live 模式编辑 Markdown，以便边写边看到接近最终效果的排版。
14. 作为用户，我想在已有草稿中继续对话，以便让 agent 基于当前文档修改。
15. 作为用户，我想默认先审查 agent 的修改建议，以便避免自动覆盖正文。
16. 作为用户，我想随时切换到自动应用模式，以便在高信任场景快速迭代。
17. 作为用户，我想接受或拒绝 agent 的修改建议，以便控制文档最终内容。
18. 作为用户，我想看到 agent 修改后的完整预览，以便理解接受后的效果。
19. 作为用户，我想系统用结构化 patch 应用修改，以便减少误覆盖。
20. 作为用户，我想 patch 冲突时系统不要自动合并，以便避免错误写入。
21. 作为用户，我想每次应用修改都有版本记录，以便随时回滚。
22. 作为用户，我想从旧版本另存为新文档，以便探索不同写法。
23. 作为用户，我想看到 agent 执行过程，以便知道它正在做什么。
24. 作为用户，我想生成后回看 trace，以便理解文档为什么这样写。
25. 作为用户，我想关键事实和结论带引用，以便验证来源。
26. 作为用户，我想在工作台中点击 citation chip，以便查看证据卡。
27. 作为用户，我想最终 Markdown 保持脚注或链接引用，以便文档可移植。
28. 作为用户，我想图表先以内联 Markdown 代码块形式进入文档，以便文档完整可读。
29. 作为用户，我想高价值图表后续可保存为图表资产，以便复用。
30. 作为用户，我想把最终文档后续发布到某个项目 Space，以便把全局主稿分发到项目资产中。
31. 作为用户，我想同一文档可发布到多个项目 Space，以便满足不同项目路径和版本需要。
32. 作为用户，我想把成功文档泛化成模板，以便复用结构。
33. 作为用户，我想 agent 帮我移除模板中的敏感项目内容，以便安全共享模板。
34. 作为用户，我想把创作计划保存为 preset，以便复用常见流程。
35. 作为用户，我想 Doc 专用 skill 在 Tack 可见，以便审计和治理 agent 能力。
36. 作为管理员，我想按 namespace 管理 skill，以便区分 doc、common、code、draw、system 能力。
37. 作为用户，我想复制系统 doc skill 做私有定制，以便调整 prompt、工具和模型路由。
38. 作为用户，我想系统 skill 原件只读，以便升级时保持稳定。
39. 作为用户，我想跨 namespace 调用在 trace 中可见，以便知道文档生成是否调用了 draw 或 common 能力。
40. 作为协作者，我想未来能通过文档级权限参与编辑，以便跨项目文档不依赖单一 codeset 权限。

## 实施决策

- `/workbench/doc` 是跨项目创作工作台，不是跨项目资产管理页。
- `/doc-collections` 继续作为文档资产管理入口。
- `/diagram-sets` 继续作为图表模板和图表资产管理入口。
- 跨项目生成结果默认落到 `documents`，进入系统 collection `创作草稿`。
- `创作草稿` 对用户可见、可管理，但 collection 本身应受保护，不建议允许删除。
- Prompt-first 规划阶段不创建正式文档；用户确认计划后才创建。
- Manual-first 一旦用户写入标题或正文，就创建正式草稿和初始版本。
- 中间文档区默认 Live 模式，可基于现有 Space Live 模式重构。
- Workbench Doc 的 Live 编辑器第一版默认不启用协同编辑。
- 当前文档存在时，右栏 prompt 默认作用于当前文档，不另建草稿。
- 打开已有文档时，右栏默认开启新会话，历史 session 通过版本和 trace 回看。
- Agent 修改必须走 proposal pipeline；确认模式停在 proposal，自动模式自动接受 proposal。
- MVP proposal 操作集包括 `replace_document`、`append_section`、`replace_section`。
- `replace_document` 只用于初次生成、空文档或用户明确要求重写整篇。
- Proposal 需要同时保存结构化 patch 和应用后完整预览。
- Patch 定位以 Markdown AST 为主，文本 diff 为辅。
- Patch 冲突第一版不做自动 merge，标记 `conflicted`，用户可重新生成。
- 所有 agent 应用和手写 checkpoint 都进入 `document_revisions`。
- 文档版本历史支持查看、对比、恢复、从旧版本另存为新文档。
- 同一文档内不做多分支；探索路线通过 fork 新文档解决。
- 文档模板是独立一等模型，不复用 `documents`。
- 文档模板第一版就必须版本化。
- 文档模板正文第一版固定 Markdown，变量 schema 用 JSON。
- 文档模板允许图表占位符。
- 图表占位符可显式绑定默认 diagram set version，也可运行时由 agent 或用户选择。
- MVP 只做系统模板只读选择器，不做完整 `/document-templates` 管理页。
- Doc Creation 后端聚合 API 使用 `/doc-creation`，区别于 `/documents`。
- 手写草稿创建和保存也走 `/doc-creation`，不让前端拼底层 `/documents` 流程。
- 创作计划是独立记录 `doc_creation_plans`，不是只存在 agent session JSON。
- 创作计划必须有结构化 schema，并由后端校验。
- Skill 增加一等 `namespace` 字段。
- Namespace 建议值：`doc`、`common`、`code`、`draw`、`system`。
- Tack Skills/Workflows 需要显示 namespace badge，并支持 namespace 过滤。
- Workbench Doc 默认只使用 `doc` 和 allowlisted `common` skill。
- Doc skill 可内部调用 draw 能力，但用户主入口仍是 doc 创作 skill。
- 跨 namespace 调用必须在 trace 中展示调用链。
- 完整通用 `agent_trace_events` 后置；MVP 先复用现有 agent steps。
- Trace 不保存完整 hidden reasoning，只保存面向用户的 reasoning summary、证据链和工具摘要。
- MVP 不实现联网搜索，但计划 schema 预留 `web_policy`。
- MVP 不实现自动发现项目，先支持手动选择多个项目来源。
- MVP 不实现发布到 Space。
- MVP 不实现 Doc/Draw 联动。
- MVP 不实现协作者 UI，但建立 `document_collaborators` 模型和服务边界。
- MVP 不实现 `doc_creation_presets`，只预留。

## 测试决策

- 测试应验证外部行为，不验证内部实现细节。
- API 测试应覆盖 `/doc-creation` 的文档创建、计划校验、proposal 创建、proposal apply/reject、revision 查询。
- 数据层测试应覆盖 revision 链、current revision 指针、base revision 冲突、system collection ensure。
- Skill 测试应覆盖 namespace seed、namespace 过滤、系统 skill 只读、复制 skill 继承 namespace。
- 前端测试应覆盖三栏基本状态、Live 编辑创建草稿、proposal 预览、接受/拒绝、冲突提示。
- 权限测试应覆盖 MVP owner-only 行为，并为后续 collaborator role 预留服务层测试。
- Agent 流程测试应覆盖 prompt-first 计划、无项目计划、手动多项目计划、基础 agent steps 展示。
- 模板测试应覆盖系统模板 list/get、模板版本锁定进 provenance。
- 回归测试应确认 `/doc-collections`、`/diagram-sets`、`/codesets/:id/space`、`/tack` 旧功能不因新增模型失效。

## 范围外

- 联网搜索真实工具、外部网页快照摘要、外部引用校验。
- 自动发现项目和候选项目解释 UI。
- 发布或同步到项目 Space。
- Doc 与 Draw 的跳转编辑和返回 proposal。
- 完整文档模板管理页。
- 创作 preset 保存和复用。
- 文档协作者 UI、邀请、评论线程、多人实时协同。
- 完整 `agent_trace_events` execution graph。
- 三方 merge 或复杂 patch 自动合并。
- 同一文档内多分支。

## 进一步说明

- 数据模型和权限边界按一步到位设计，但实施必须分阶段。
- MVP 的目标不是 demo，而是最小可用闭环：创建草稿、Live 编辑、结构化计划、proposal、revision、Tack doc skill 治理。
- 后续可用 `to-issues` 把本 PRD 拆成多张独立 issue，避免一个大 issue 承载所有实现。
