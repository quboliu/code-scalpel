# 01 需求 —— profile 切片5：file:line 深链导航（前端）

> 父任务 `202606220232` 切片5（最后一切片）。纯前端。

## 目标

把 profile 正文里的 `path/file.ext:line`（切片2/4 已大量产出，dogfood 12-13 处）变成**可点击内链**，点击跳转到文件查看器并定位到该行——让"引用真实代码"从文字升级为可导航。

## 现状

- profile 经 `ProfileCardReader` → `MarkdownView`（ReactMarkdown + remarkGfm + remarkObsidianThings）渲染；file:line 当前是纯文本。
- 文件查看器 `/codesets/[id]/files` **已支持 `?path=&line=&col=` 深链**（page.tsx 读 searchParams）——目标已存在，无需后端改动。
- MarkdownView 的 `remarkObsidianThings`/`transformInlineSyntax` 已是「文本节点拆分 + 自定义节点」模式，可复用。

## 方案要点（复用既有模式，不堆补丁）

- MarkdownView 加可选 `fileLinkBase` prop；提供时挂一个 remark 闭包插件 `transformFileRefs`：正则匹配 `(?:[\w.-]+/)+[\w.-]+\.\w{1,6}:\d+(-\d+)?`（要求含 `/` 避开 domain:port），跳过 code/link 节点，拆文本→link 节点（url=`${base}?path=&line=`）。
- `a` 组件覆盖：`/` 开头内链走 `next/link`（SPA 导航），`#`/外链不变。
- `ProfileCardReader` 透传 `fileLinkBase=/codesets/{id}/files`。

## 非目标

- 不改后端、不改文件查看器（深链已支持）；不动其它 markdown 场景行为（fileLinkBase 不传则零变化）。

## 验收

- `tsc --noEmit` 无新错。
- live（puppeteer 症状级）：dogfood profile 页 file:line 渲染为可点击链接，href 指向 `/codesets/{id}/files?path=...&line=...`；点击跳转文件查看器定位该行；console error 0。
