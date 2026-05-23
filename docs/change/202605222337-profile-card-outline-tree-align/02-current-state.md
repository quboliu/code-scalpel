# 现状分析

## 文档信息

- Task ID: `202605222337-profile-card-outline-tree-align`
- 日期: 2026-05-22

## 当前实现位置

Profile Card Outline 当前仍在项目详情页内联实现：

```text
web/app/src/app/(dashboard)/codesets/[id]/page.tsx
```

相关代码：

- `ProfileCardReader`
- `extractMarkdownHeadings(markdown, PROFILE_HEADING_PREFIX)`
- `outlineCollapsed`
- `activeId`
- `scrollToHeading`

## 当前 Outline 结构

当前实现将 heading 扁平遍历为 `<a>` 列表：

```tsx
{headings.map((heading) => (
  <a
    className={cn(...)}
    style={{ paddingLeft: `${8 + Math.max(0, heading.depth - 1) * 12}px` }}
  >
    {heading.text}
  </a>
))}
```

## 当前问题

1. 结构仍是 flat list，不像参考截图中的树形目录。
2. 层级只靠 `paddingLeft`，缺少竖向导线。
3. 缺少每个父节点的展开/收起箭头。
4. active 项虽然已去掉黄色左边框，但仍是普通列表选中态，不像参考截图中的横向灰色块。
5. 层级文字权重没有体系化，扫描体验不够像正式文档导航。

## 数据流

```text
Markdown
  -> extractMarkdownHeadings()
  -> flat headings
  -> outline nav
  -> click item
  -> scrollToHeading()
  -> activeId follows scroll position
```

本次需要在 `flat headings -> outline nav` 之间增加树形结构推导。

## 可复用能力

1. `extractMarkdownHeadings` 已提供 `id / depth / text`。
2. `activeId` 已能随正文滚动更新。
3. `scrollToHeading` 已封装点击跳转逻辑。
4. `lucide-react` 已在项目中使用，可继续使用 `ChevronDown` 并新增 `ChevronRight`。

## 不应改动的部分

- Markdown 渲染组件 `MarkdownView`。
- Profile Card 正文样式。
- Profile Card API 和生成任务。
- Space/Tasks 页面。
