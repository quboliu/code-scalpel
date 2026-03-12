# 现状分析

## 目录页面主题

- 硬编码暗色类名：`bg-zinc-950`, `text-zinc-100`, `border-zinc-800` 等
- 与应用浅色主题（CSS 变量 `--background`, `--foreground`）不一致
- 文件浏览器已有 dark/light 切换，存储在 `localStorage['files.code-theme']`

## 文件浏览器

- 路由：`/projects/{id}/files?path={filePath}`
- 仅支持 `path` 参数，不支持 `line` 参数
- 行号渲染在 `<tr>` 中，无 id/ref，无法通过 anchor 定位
- 行号格式：`<td>{index + 1}</td>`

## 目录页面文件列

- 文件名以纯文本显示，不可点击
- 实体有 `file` 和 `start_line` 属性可用于定位
