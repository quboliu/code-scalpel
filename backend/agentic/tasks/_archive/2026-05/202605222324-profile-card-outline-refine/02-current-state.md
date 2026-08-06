# 现状分析

## 文档信息

- Task ID: `202605222324-profile-card-outline-refine`
- 日期: 2026-05-22

## 当前 Git 状态

当前 `main` 最新提交为：

```text
57b25df feat(profile-card): redesign overview reader
```

该提交包含上一轮整体重设计，包括独立 `profile-card-reader.tsx`、局部 CSS、测试和变更文档。用户已明确要求回退到修改之前。

## 修改前的 Profile Card 实现

回退目标提交之前的实现位于 `28e2611`：

- `ProfileCardReader` 内联在 `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`。
- Profile Card 外层使用原有 `Card/CardContent`。
- Outline 使用左侧 `aside`，支持展开/收起。
- Markdown 正文使用 `MarkdownView` 与 `PROFILE_PROSE_CLASS`。

## 当前 Outline 样式问题

旧版 Outline 的 item class 关键片段为：

```tsx
'mb-0.5 flex min-h-8 items-center rounded-md border-l-2 px-2 py-1.5 text-left text-xs leading-5 transition-colors'
activeId === heading.id
  ? 'border-primary bg-background text-foreground shadow-sm'
  : 'border-transparent text-muted-foreground hover:bg-background/70 hover:text-foreground'
```

问题点：

1. `border-l-2` 和 `border-primary` 在当前主题中呈现为黄色小边框，视觉比较突兀。
2. active 状态同时有左边框、背景、阴影，层次略重。
3. hover 和 active 的差异主要依靠黄色边框，不够克制。

## 数据流和交互

```text
ProfileCardReader
  -> extractMarkdownHeadings(markdown)
  -> nav headings
  -> click outline item
  -> scrollContainer.scrollTo(...)
  -> update activeId
  -> MarkdownView headingAnchors
```

本次不改变数据流和交互逻辑，只调整 className。

## 受影响模块

- 直接影响：项目详情页 Profile Card Outline。
- 不影响：Space 页面、Tasks 页面、Profile Card 生成任务、后端 API。
