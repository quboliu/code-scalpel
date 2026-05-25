# 需求分析：Space markdown 页边距进一步缩小

## 文档信息

- Task ID: 202605242255-space-markdown-padding-smaller
- 日期: 2026-05-24
- 等级: S 级（多处改动但每处 1-2 行，CSS + JSX 微调）

## 背景

前次任务 `202605241200-space-ux-polish` 已经把 markdown 编辑器/预览 Tailwind padding 从 `px-6 py-4` 缩小到 `px-3 py-2`，但用户继续反馈"页边距太大"。

排查后定位真正原因：**Tailwind padding 不是主因**。`obsidian-things-scoped.css` 中：

```css
.things-markdown .markdown-preview-view,
.things-markdown .markdown-rendered {
    max-width: var(--line-width);   /* 默认 40rem ≈ 640px */
    margin: 0 auto;                  /* 居中 */
}
```

这条规则把内容卡死在 640px 居中，左右两侧形成大块空白——这才是"页边距大"的视觉来源。Tailwind 的 px-3 改成 0 也无济于事。

## 目标

1. Live 编辑器（默认模式）撑满容器宽度
2. Split 模式的右侧 markdown 预览也撑满（左右两栏本就窄）
3. Tailwind padding 进一步缩到 `px-2 py-1`，让左右更贴边
4. Read 模式保留窄列居中（阅读模式视觉舒适）

## 非目标

- 不改 `things-markdown` 主题的字体、heading 间距、代码块样式（这些是用户偏好的样式）
- 不动其他用到 `things-markdown` 的地方（如 `doc-card-preview` 卡片预览，保留窄列）
- 不动 Monaco 编辑器（split 左栏）

## 影响范围

- 前端 CSS：新增 1 个 utility class
- 前端 React：`MarkdownEditor.tsx` 3 处加 className，padding 微调

## 验收标准

1. 进入 Space 默认 Live 模式 → 内容横向铺满到容器边缘（保留 px-2 py-1 微小缓冲）
2. 切换到 Split 模式 → 右侧预览也铺满，不再居中卡 640px
3. 切到 Read 模式 → 仍保留居中窄列（不变）
4. 不影响 doc-card-preview 等其他 things-markdown 使用场景
