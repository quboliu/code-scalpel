# 现状分析

## 文档信息

- Task ID: 202605221317-profile-card-outline
- 日期: 2026-05-22

## 当前实现位置

- 项目详情页: `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- markdown 渲染组件: `web/app/src/components/doc-collection/MarkdownView.tsx`
- Space 文件页: `web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`

## 关键代码路径

- `ProjectDetailPage` 使用 `useQuery` 调用 `api.space.profileCard(projectId, locale)`。
- 当 `profileCard?.found && profileCard.content?.content` 为真时，页面在 Profile Card 区块中渲染：
  - `Card`
  - `CardContent className="p-5"`
  - 内部 `div className="max-h-[520px] overflow-auto"`
  - `MarkdownView markdown={profileCard.content.content}`
- `MarkdownView` 基于 `ReactMarkdown` + `remark-gfm`，并自定义 `pre` 组件把图表 fenced block 渲染为图。

## 数据流与调用链

1. 浏览器进入 `/codesets/:id`。
2. `ProjectDetailPage` 并发加载项目信息、任务列表和 Profile Card。
3. Profile Card API 返回 markdown 内容。
4. `MarkdownView` 将 markdown 渲染成 HTML/React 结构。
5. 当前页面只提供垂直滚动容器，没有目录数据、heading id、active heading 或收起状态。

## 已知问题

- Profile Card 长文档缺少结构导航。
- `MarkdownView` 不会给标题自动加 `id`，无法通过目录链接锚定章节。
- 项目详情页没有本地解析 markdown heading 的逻辑。
- 当前 Profile Card 阅读容器只有一个滚动区，左侧大纲需要与正文滚动和跳转逻辑协调。

## 相关模块、接口、配置、表结构

- 本任务只涉及前端 UI 与前端 markdown 解析。
- 不涉及后端 API、数据库、部署配置。
- `api.space.regenerateProfileCard` 仍只负责手动生成/重新生成，不在本任务中修改。

## 可能受影响的上下游

- 所有使用 `MarkdownView` 的页面若共享 heading anchor 逻辑，可能受轻微 DOM 结构影响。
- 因此设计应把 heading anchor 做成显式可选能力，默认不改变其它调用方行为。
- Profile Card 区块布局变化可能影响窄屏显示，需要用响应式 CSS 验证。
