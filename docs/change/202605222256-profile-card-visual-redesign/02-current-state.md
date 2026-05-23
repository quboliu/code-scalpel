# 现状分析

## 文档信息

- Task ID: `202605222256-profile-card-visual-redesign`
- 日期: 2026-05-22

## 当前实现位置

Profile Card 位于 `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`：

- `ProfileCardReader`：负责大纲和 Markdown 阅读器。
- `PROFILE_PROSE_CLASS`：当前正文 `prose` 类。
- `profileCardMutation`：触发重新生成。
- `api.space.profileCard`：读取当前语言 Profile Card。

Markdown 渲染使用复用组件：

- `web/app/src/components/doc-collection/MarkdownView.tsx`
- `web/app/src/components/doc-collection/markdown-headings.ts`

## 当前数据流

```text
ProjectDetailPage
  -> useQuery(['space-profile-card', projectId, locale])
  -> api.space.profileCard(projectId, lang)
  -> ProfileCardReader(markdown, locale)
  -> extractMarkdownHeadings(markdown)
  -> MarkdownView(markdown, headingAnchors)
```

## 当前 UI 结构

1. 外层页面标题、分析按钮、上传按钮。
2. 统计卡片。
3. Profile Card 区：
   - 一个简单标题行；
   - 重新生成按钮；
   - `Space` 文本链接；
   - 一个 `Card` 容器；
   - 内部 `ProfileCardReader` 使用左右布局。
4. `ProfileCardReader`：
   - 左侧大纲宽度 `lg:w-64`，折叠后 `lg:w-12`；
   - 右侧正文滚动容器，高度 `h-[min(620px,calc(100vh-220px))]`；
   - 正文使用 `prose prose-sm`。

## 已知问题

1. 视觉层次弱：Profile Card 只是普通卡片里放 Markdown，没有报告感。
2. 正文偏小、行距和留白不足，长文档读起来拥挤。
3. 大纲栏像附加工具栏，和正文缺少整体阅读器关系。
4. 顶部标题区信息少，只能看到“Profile Card”和操作按钮，缺少文档状态、章节规模等扫描信息。
5. 移动端大纲仍占据顶部空间，折叠和正文关系不够自然。
6. 外层 `Card` 与内部边框组合后显得厚重。

## 相关模块和接口

- 前端 API：`api.space.profileCard(projectId, lang)`。
- 重新生成 API：`api.space.regenerateProfileCard(projectId, { force: true })`。
- Space 跳转：`/codesets/:id/space?path=profile-card.md`。
- Tasks 观测页：`/tasks/profile-cards`。

本次不修改 API、数据结构或后端逻辑。

## 可能受影响的上下游

- 上游：Profile Card API 返回内容不变。
- 下游：项目详情页 Overview 展示效果变化。
- 横向：`MarkdownView` 是共享组件，本次不改其默认行为，避免影响文档集合、QA、Agent 等其它 Markdown 场景。
