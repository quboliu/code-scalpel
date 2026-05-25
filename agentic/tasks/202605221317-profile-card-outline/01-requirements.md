# 需求分析

## 文档信息

- Task ID: 202605221317-profile-card-outline
- 日期: 2026-05-22
- 任务分级: A 级

## 需求背景

用户在 `http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0` 查看项目详情页时，Profile Card 长文档缺少左侧大纲栏。Profile Card 内容较长时，用户难以快速理解文档结构和跳转到关键章节。

## 目标

- 在项目详情页 Profile Card 区块左侧增加大纲栏。
- 大纲从 Profile Card markdown 标题自动生成。
- 大纲必须可收起，收起后不挤占正文宽度。
- 点击大纲项应能滚动到对应标题。
- 在移动端或窄屏下保持可用，不产生内容重叠。
- 方案和代码改动均需由本机 `agy` 评审；评审意见由当前代理判断是否合理后再采纳。

## 非目标

- 不修改 Profile Card 生成时机、生成 prompt 或后端任务状态机。
- 不修改 `/space` 文件编辑页面的整体布局。
- 不新增后端接口、数据库表或配置项。
- 不引入新的 markdown 渲染依赖。

## 输入输出

- 输入: `api.space.profileCard(projectId, locale)` 返回的 markdown 内容。
- 输出: 项目详情页 Profile Card 区块中的可折叠大纲栏、带 heading anchor 的正文阅读区。

## 影响范围

- 前端项目详情页: `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- Markdown 渲染能力: `web/app/src/components/doc-collection/MarkdownView.tsx`
- 可能新增 markdown heading 解析辅助模块和测试。

## 约束条件

- 必须遵循现有 React、Next.js、Tailwind、lucide 图标和 `MarkdownView` 组件模式。
- 不得把 UI 做成嵌套卡片；Profile Card 区块仍使用现有卡片边界。
- 大纲栏需要从 markdown 源文本稳定解析，避免 fenced code block 中的 `#` 被误识别。
- heading id 生成逻辑必须与大纲解析逻辑一致，避免点击目录找不到目标。

## 风险点

- 如果只在大纲端生成 id，而 markdown 正文标题没有同步 id，跳转会失效。
- 如果直接全局改变 `MarkdownView` heading 渲染，可能影响其它 markdown 场景。
- Profile Card 含重复标题时，anchor id 需要去重。
- 窄屏下左栏和正文并排可能造成拥挤，需要响应式布局。

## 验收标准

- Profile Card 有内容时，左侧出现“大纲 / Outline”区域。
- 点击大纲条目可以滚动到对应章节。
- 大纲栏可通过按钮收起和展开。
- 没有 markdown 标题时，大纲栏显示空状态或不阻断正文阅读。
- `npm`/TypeScript 相关检查通过，必要单元测试通过。
- 设计评审和代码评审均已调用 `agy`，并记录评审结论。
