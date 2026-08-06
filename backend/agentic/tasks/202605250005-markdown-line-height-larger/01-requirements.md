# 需求分析：markdown 默认行距加大

- Task ID: 202605250005-markdown-line-height-larger
- 日期: 2026-05-25
- 等级: S 级（1 行 CSS 变量调整）

用户反馈"目前 markdown 的默认行距有点小，可以稍微大一点点"。things 主题在 `:root` 上设了 `--line-height: 1.5`，应用到 `.markdown-rendered { line-height: var(--line-height) }`。

参考：Obsidian、Notion 等阅读型 markdown 默认 1.6~1.7；Tailwind prose 默认 1.75；技术文档常用 1.7。

变更：`obsidian-things-scoped.css` `--line-height: 1.5` → **1.7**（介于 1.6 紧凑感与 1.75 宽松感之间，"稍微大一点点"的标尺）。

只动 things 主题的默认变量，不动具体 element（h1-h6 行内行高、code block 单独 line-height 等）保持原状。Live/Split/Read + Profile Card 都用 things-markdown，统一受益。

## 验收

- 浏览器在 Space 默认 Live 模式 markdown 段落行距视觉变松（约 6.6px 多间隔，1.5 → 1.7 在 16px 字号下增加 ~3.2px/行）
- 不破坏 heading / code block 等独立 line-height 元素
