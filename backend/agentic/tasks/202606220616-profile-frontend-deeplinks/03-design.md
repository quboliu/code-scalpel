# 03 方案设计 —— file:line 深链（前端）

## 复用点（不新造轮子）

- `MarkdownView` 既有 `transformInlineSyntax`：递归 children、跳过 `SKIP_INLINE_TRANSFORM`（code/inlineCode/link…）、文本节点按 token 拆分 → 自定义 mdast 节点。切片5 镜像此模式。
- 文件查看器 `/codesets/[id]/files` 已读 `?path=&line=&col=` → 目标 URL 现成。

## 实现（MarkdownView.tsx）

```
const FILE_REF_TOKEN = /(?:[\w.\-]+\/)+[\w.\-]+\.\w{1,6}:\d+(?:-\d+)?/g
fileRefNode(matched, base): mdast link
  path = matched 至最后一个 ':'，line = ':' 后首段（取 start，丢 -end）
  url = `${base}?path=${encodeURIComponent(path)}&line=${line}`
  hProperties.className=['code-ref'], data-file-ref=path
splitFileRefs(value, base): 按 token 拆 text → [text, link, text…]
transformFileRefs(node, base): 递归、跳过 SKIP_INLINE_TRANSFORM、拆文本节点
```

- 新增可选 prop `fileLinkBase`；`remarkPlugins` useMemo 内：有 base 时 push `() => (tree) => transformFileRefs(tree, base)`（类型 `PluggableList`）。
- `components.a` 覆盖：`href.startsWith('/')` → `<Link>`（SPA），否则 `<a>`；剔除 ReactMarkdown 的 `node` prop 避免告警。

## page.tsx

- `ProfileCardReader` 加 `fileLinkBase?` 透传给 MarkdownView。
- 调用处传 `fileLinkBase={`/codesets/${projectId}/files`}`。

## 正则取舍

要求路径至少一个 `/`：profile 的 file:line 皆 `pkg/.../x.go:NN`（含 /），同时避开 `example.com:80` 之类 domain:port 误匹配。`:start-end` 取 start 行跳转。

## 兼容/回滚/验证

- 纯增量：`fileLinkBase` 不传 → 行为零变化（doc-collections/chat 等不受影响）；`a` 覆盖仅把 `/` 内链转 Link（# 锚点/外链不变）。
- 回滚 = 不传 fileLinkBase（或移除 prop）。
- 验证：`tsc --noEmit`；puppeteer 看 profile 页 file:line 成链接 + href 正确 + 点击跳转 + console 0。
