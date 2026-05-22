# 需求分析

## 文档信息

- Task ID: 202605220423-space-profile-card-design
- 日期: 2026-05-22
- 任务级别: A 级设计任务；后续实现会涉及数据库结构、项目级 API 与后台生成流程，实际开发阶段应按 P 级风险处理。

## 需求背景

当前项目分析结果主要散落在 Overview、Graph、Files、QA、Agent、Artifacts 等模块中。用户希望每个项目拥有一个统一的项目知识空间，用来沉淀项目相关文档、图表、图片和表格数据。同时，项目分析完成后系统应自动生成一份高质量的项目画像文档 `profile-card.md`，其详细程度与信息布局对标 Google Code Wiki 的 `golang/go` 页面，让 Overview 不再只是任务统计和入口导航，而是默认展示项目的完整知识首页。

## 目标

1. 每个项目新增 `space` 模块，作为项目级知识资产空间。
2. `space` 支持存放与当前项目相关的 Markdown、图表源文件、图片和 CSV 文件。
3. `space` 为不同文件类型提供预览能力。
4. Markdown 和 CSV 提供编辑能力。
5. 项目创建并完成分析后，默认生成 `profile-card.md`。
6. `profile-card.md` 生成后同时存在于 `space` 中，并默认展示在项目 `Overview` 模块下。
7. `profile-card.md` 默认支持中英文双语。
8. `profile-card.md` 的生成能力必须注册到 `Agent Workbench`，让用户可以在 `http://192.168.67.3:3000/agent-workbench` 中看到该能力本身。
9. 生成能力可以调用 LLM、知识图谱、代码分析工具、图表工具和 skill，但过程必须可解释、可重跑、可观察。

## 非目标

1. 本任务只产出需求与详细设计，不直接实现代码。
2. 初版不要求对所有文件类型提供编辑能力；图片和图表源文件可先以预览为主。
3. 初版不要求实现多人实时协同编辑。
4. 初版不要求支持任意二进制文件；只支持明确白名单类型。
5. 初版不要求 `profile-card.md` 达到完全自动正确，必须保留“AI 生成需核对”的透明提示。

## 输入输出

### 输入

- 项目基本信息：名称、描述、语言、来源、可见性。
- 最近一次成功分析 job：commit hash、分析选项、源码文件树。
- 图谱分析结果：包、文件、符号、调用关系、依赖、热点、复杂度、循环依赖等。
- 可检索源码证据：关键文件片段、函数/类型定义、调用链。
- LLM 与系统内置 skill/tool 的执行结果。
- 用户当前语言偏好。

### 输出

- 项目 `space` 下可浏览和编辑的项目知识文件。
- 默认中文文件 `profile-card.md` 与英文文件 `profile-card.en.md`，必要时可生成双语导出版。
- Overview 默认渲染 `profile-card.md` 的当前语言版本。
- Agent Workbench 中可见的 `Project Profile Card` 或等价命名能力。
- 生成过程的 agent session、步骤、工具调用、来源 job 和更新时间。

## 影响范围

- 后端模型：需要新增项目空间文件、版本、生成状态等模型。
- 后端 API：需要新增 `/projects/:id/space/*` 相关接口，并扩展自动生成触发点。
- 后台任务：需要在分析成功后触发或排队生成 `profile-card.md`。
- Agent/Skill：需要新增系统级能力并在 Agent Workbench 可见。
- 前端：需要新增 Space 标签页、文件预览器、Markdown/CSV 编辑器、Overview profile-card 展示区。
- 存储：文本类文件可内联存储，图片等二进制文件应进入对象存储。
- 权限：需要沿用项目 owner/public 读写边界。

## 约束条件

- 所有落盘文档使用中文。
- 生成能力必须对用户透明，不能只做隐藏后台逻辑。
- Overview 默认展示必须以 Space 中的 profile 文件为数据源：中文读取 `space/profile-card.md`，英文读取 `space/profile-card.en.md`，避免把内容复制到 Overview 私有字段。
- 双语能力必须默认存在，不能依赖用户手工二次生成。
- Space 文件路径必须防路径穿越，不能访问源码归档以外的系统路径。
- SVG、Markdown、CSV 渲染必须防 XSS。
- 生成内容必须保留来源信息、更新时间、source job、commit hash 和 AI 生成提示。

## 风险点

- 数据库结构新增会影响迁移和回滚。
- 二进制文件上传与预览涉及大小限制、MIME 校验和对象存储可用性。
- `profile-card.md` 自动生成可能耗时较长，不能阻塞项目分析主流程。
- LLM 输出可能虚构，需要通过源码证据和图谱工具约束。
- 双语内容可能出现结构不一致，需要定义统一章节骨架。
- Overview 直接渲染大型 Markdown 可能影响首屏性能，需要懒加载和骨架屏。
- Agent Workbench 注册能力若只新增后台 job 而不新增 skill，会违背透明性要求。

## 验收标准

1. 每个项目都有可访问的 `Space` 模块入口。
2. `Space` 能列出、打开、预览 Markdown、CSV、Graphviz/DOT、PNG、JPEG、SVG。
3. Markdown 和 CSV 可编辑并保存为新版本。
4. 项目成功分析后自动生成或排队生成 `profile-card.md`。
5. `profile-card.md` 在 `Space` 中可见。
6. 项目 Overview 默认显示 `profile-card.md`，并跟随语言偏好展示中文或英文。
7. `Agent Workbench` 能看到 `profile-card` 生成能力，包含说明、工具步骤和可运行入口。
8. 生成记录包含 source job、commit hash、语言、生成时间、执行 session 和工具调用证据。
9. 失败时 Overview 和 Space 有明确状态，不显示空白页面。
10. 后续实现阶段必须完成构建、单元测试、API 测试和浏览器症状级验证。
