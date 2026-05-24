# 方案设计

## 文档信息

- Task ID: 202605221317-profile-card-outline
- 日期: 2026-05-22

## 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 只用正则解析标题，目录点击 `#id`，不改 `MarkdownView` | 改动少 | 正文标题没有稳定 id，跳转不可靠 | 放弃 |
| B | 在 Profile Card 本地解析标题，同时扩展 `MarkdownView` 支持可选 heading anchor | 跳转可靠，影响范围可控，可复用 | 需要新增辅助模块和少量测试 | 采用 |
| C | 引入 remark/rehype slug 与 toc 插件 | 标准化程度高 | 新依赖与全局渲染链路风险较高 | 暂不采用 |

## 最终方案与选择理由

采用方案 B：

- 新增 markdown heading 辅助模块，提供 `extractMarkdownHeadings()` 与 `slugifyHeading()`。
- `extractMarkdownHeadings()` 跳过 fenced code block，只解析 ATX heading（`#` 到 `######`），并处理重复标题去重。
- heading 文本在生成 slug 前清洗常见 markdown 行内修饰，包括粗体、斜体、删除线、行内代码和链接文本，尽量与 `ReactMarkdown` 渲染后的纯文本保持一致。
- `MarkdownView` 新增可选参数 `headingAnchors?: boolean` 和 `headingIdPrefix?: string`。默认关闭，保持其它 markdown 场景 DOM 不变。
- `MarkdownView` 在组件内部使用每次渲染都会重置的局部计数器生成 heading id，不使用模块级全局变量，避免重复标题在 React 重渲染后漂移。
- 项目详情页新增 Profile Card 阅读组件，在左侧渲染大纲，右侧渲染正文。
- 大纲栏使用本地 state 控制展开/收起，收起时只保留窄按钮栏。
- 桌面端使用左栏 + 正文双栏；窄屏下大纲置于正文上方，避免横向拥挤。
- 大纲点击不依赖浏览器默认 hash 跳转，而是在 Profile Card 正文滚动容器内编程式滚动到目标 heading。
- 正文滚动时维护轻量 `activeId`，用于高亮当前章节。

选择理由：

- 目录解析与正文 heading id 使用同一套 slug 逻辑，能保证跳转一致。
- 可选能力不会改变其它 `MarkdownView` 使用方的默认行为。
- 不引入新依赖，降低构建和 bundle 风险。

## 变更点清单

- 新增 `web/app/src/components/doc-collection/markdown-headings.ts`
  - 定义 heading 数据结构。
  - 提供 markdown heading 解析和 slug 去重。
- 修改 `web/app/src/components/doc-collection/MarkdownView.tsx`
  - 新增可选 heading anchor 渲染。
  - heading 组件从 React children 提取文本，使用同一 slug 逻辑生成 id。
- 修改 `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
  - 新增 Profile Card 阅读子组件。
  - 增加可折叠大纲栏、目录条目点击跳转。
  - 无标题时隐藏大纲栏，让正文占满宽度。
- 新增/更新测试
  - 覆盖 fenced code block 跳过、重复标题去重、基础 slug 规则。

## 接口、数据结构、配置变更

- 无后端接口变更。
- 无数据库变更。
- 无配置变更。
- 前端组件新增可选 props：
  - `MarkdownView.headingAnchors?: boolean`
  - `MarkdownView.headingIdPrefix?: string`

## 兼容性影响

- `MarkdownView` 默认行为保持不变。
- 只有显式传入 `headingAnchors` 的 Profile Card 正文会生成 heading id。
- 不依赖浏览器 hash 作为跳转机制，避免局部滚动容器与窗口滚动冲突。
- 目录项可保留 `href="#id"` 作为语义和降级，但点击事件会优先执行局部容器滚动。

## 回滚方案

- 回滚新增辅助模块、`MarkdownView` 可选 props 和 Profile Card 阅读组件改动。
- 因无后端和数据变更，回滚只需恢复前端代码并重新构建部署。

## 验证方案

- 运行针对 markdown heading 辅助模块的单元测试。
- 运行前端构建或 TypeScript/Next 检查。
- 本地或 3000 页面进行症状级验证：
  - 打开 `/codesets/d90cc154-53cc-4693-809b-94d201f26af0`。
  - 确认 Profile Card 左侧出现大纲栏。
  - 点击大纲项后正文滚动到相应章节。
  - 点击收起按钮后大纲栏收起，再点击可展开。
  - 检查页面底部没有新增渲染错误。

## agy 设计评审处理方式

- 将本设计文档提交给 `agy`。
- 对 `agy` 输出逐条判断：
  - 合理且在本任务范围内的意见，更新设计后实施。
  - 不合理、超出范围或引入高风险依赖的意见，记录不采纳原因。
