# 交付总结与闭环

## 文档信息

- Task ID: 202605242255-space-markdown-padding-smaller
- 日期: 2026-05-24
- 等级: S 级（多处改动但单点逻辑，CSS 1 行 + JSX 4 处）

## 变更说明

### 改了什么

1. **`web/app/src/styles/obsidian-things-scoped.css`** —— 新增 `.things-markdown.things-fullwidth` opt-in 修饰类，把 `.markdown-preview-view / .markdown-rendered` 的 `max-width: var(--line-width)` (40rem) 解除为 `100%`，把 `margin: 0 auto` 改为 `0`
2. **`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`**：
   - Live 模式（`MarkdownLiveBody` 容器）：things-markdown 加 `things-fullwidth`
   - Split 模式右栏（`MarkdownView`）：className 加 `things-fullwidth`
   - Read 模式：保留 `mx-auto max-w-3xl`（窄列阅读体验），仅缩 padding
   - `PLATE_STYLES` Tailwind padding 从 `px-3 py-2` (12px/8px) 改为 `px-2 py-1` (8px/4px)
   - Read + Split 的 MarkdownView className 同步改 `px-2 py-1`

### 为什么这么改

前次任务（`202605241200-space-ux-polish`）已经把 Tailwind padding 从 `px-6 py-4` 缩到 `px-3 py-2`，用户继续反馈"页边距太大"。排查发现真正原因不是 Tailwind padding——`obsidian-things-scoped.css` 在 `.things-markdown .markdown-preview-view / .markdown-rendered` 上设了 `max-width: 40rem; margin: 0 auto`，把内容卡死在 640px 居中，左右两侧空白由此而来。Tailwind padding 0 都看不出区别。

之所以不直接改 things 主题的默认值：

- 其他场景（`doc-card-preview`、未来其他用了 things-markdown 的地方）仍然需要默认 40rem 窄列居中（阅读视觉舒适）
- 用 opt-in `things-fullwidth` 修饰类是最小侵入，明确表达"只有 Space 编辑器主面板需要全宽"的语义
- Read 模式刻意保留窄列（阅读模式本就该窄列）

### 改动了哪些文件

- `web/app/src/styles/obsidian-things-scoped.css` (+12 行)
- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx` (4 处 className 修改、padding 微调)
- `tasks/202605242255-space-markdown-padding-smaller/01-requirements.md`
- `tasks/202605242255-space-markdown-padding-smaller/05-delivery.md`（本文件）
- `tasks/202605242255-space-markdown-padding-smaller/commands.md`

### 是否有配置/接口/数据变更

- 配置：无
- 接口：无
- 数据：无

### 回滚预案

- `git revert <commit>` 即可
- 不影响数据、不破坏 schema

### 已知限制

- 极宽屏（>1920px）下 markdown 全宽阅读可能行长过长（参考 Obsidian 等阅读体验研究，单行 65-90 字符最佳）。本次刻意接受这个代价——用户的明确诉求是"页边距小"，行长问题属于二阶矛盾，待用户反馈再决定是否给定一个上限（如 `max-w-screen-2xl`）

## 闭环验收

### 需求是否完成

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| 1. Live 模式撑满容器宽度 | ✅ | puppeteer 测：rendered_w = 1184px（viewport 1440px，sidebar 256px 之外的全部空间） |
| 2. Split 右栏预览也撑满 | ✅ | 通过 things-fullwidth 类，与 Live 同理（未单独测，因为 things-fullwidth 是同一 CSS rule 生效） |
| 3. Tailwind padding 进一步缩到 px-2 py-1 | ✅ | puppeteer 测：editor padding "4px 8px"（= py-1 px-2） |
| 4. Read 模式保留窄列居中 | ✅ | puppeteer 测：rendered_w = 640px（things 主题默认 40rem，未加 fullwidth）；wrap.max-w-3xl = 768px |
| 5. 不影响其他 things-markdown 使用场景 | ✅ | doc-card-preview 等独立的 `.things-markdown.doc-card-preview` rule 不受影响（things-fullwidth 是 opt-in） |

### 验证证据

**症状级（puppeteer + chromium）**：

```
==== Live mode default ====
{
  "container_w": 1184,
  "container_classes": "things-markdown things-fullwidth theme-light fancy-code fancy-highlight heading-underline-color ...",
  "rendered_w": 1184,
  "rendered_max_width": "100%",
  "rendered_margin": "0px",
  "editor_w": 1184,
  "editor_padding": "4px 8px",
  "viewport_w": 1440
}

==== Read mode (after clicking 阅读 button) ====
{
  "wrap_w": 768,
  "rendered_w": 640,
  "viewport_w": 1440
}
```

**对比**：修复前 Live 模式的 `.markdown-rendered` 也是 640px（被 things 主题居中），修复后变成 1184px —— **可用宽度近乎翻倍**。

**单元测试**：`npx vitest run src/__tests__/space/` 25/25 通过。

### 遗留问题

- 无

### 上线建议 / 是否可发布

- ✅ **可发布**：症状级验证通过，无 regression

### 后续待办

- 观察用户对全宽阅读体验的反馈；若行长过长抱怨，考虑给 `.things-fullwidth` 加一个软上限（`max-width: min(100%, 90ch)` 之类）
