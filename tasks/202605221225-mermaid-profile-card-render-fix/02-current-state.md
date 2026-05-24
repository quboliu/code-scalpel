# 现状分析

## 当前功能实现位置

- codeset 详情页：`web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
  - 通过 `api.space.profileCard(projectId, locale)` 获取 Profile Card。
  - 若 `profileCard.found`，使用 `MarkdownView` 渲染 `profileCard.content.content`。
  - 预览区域包在 `max-h-[520px] overflow-auto` 内，用户截图中的报错位于这个内层滚动容器底部。
- Markdown 渲染器：`web/app/src/components/doc-collection/MarkdownView.tsx`
  - 使用 `ReactMarkdown + remark-gfm`。
  - 遇到 fenced code block 的语言为 `mermaid`、`graphviz`、`dot`、`d2`、`plantuml` 时，直接交给 `GraphRenderer`。
- 图渲染器：`web/app/src/components/graph-renderer/index.tsx`
  - `mermaid` 分支调用 `mermaid.default.render(...)`。
  - 成功时把返回的 `svg` 用 `dangerouslySetInnerHTML` 写入页面。
  - 异常时显示原始错误文本。

## 关键代码路径

```text
codeset detail page
  -> api.space.profileCard(projectId, lang)
  -> MarkdownView(markdown)
  -> Pre(...)
  -> GraphRenderer(engine="mermaid", source=fenceSource)
  -> mermaid.default.render(...)
  -> svg/error DOM
```

## 一手现象

- 用户截图 `/home/quboliu/WorkSpace/DataVolume/tmp-to-test/PixPin_2026-05-23_00-25-43.png` 确认：
  - 页面是目标 codeset 详情页；
  - Profile Card 内层滚动容器已经滚到底；
  - 底部出现 Mermaid 自带错误图，文字为 `Syntax error in text` 和 `mermaid version 11.13.0`。
- 静态 `curl` HTML 不包含错误文本，说明错误来自客户端 Markdown/Mermaid 渲染。
- 当前 API 返回的中文 `profile-card.md` 包含一个 ` ```mermaid ` fenced block；英文 Profile Card 不包含 Mermaid fence。
- 当前新会话下滚动内层容器到底没有复现该错误，且当前中文内容和用户截图可见问题清单不完全一致，说明用户截图很可能来自上一版生成内容或浏览器缓存。但渲染路径仍存在同类非法 Mermaid 输入直出错误 SVG 的风险。

## 已知问题

- `MarkdownView` 对 `mermaid` fence 默认信任输入，把 LLM 生成或用户编辑的 Mermaid 全量交给渲染器。
- `GraphRenderer` 没有在 `render` 前做 `parse` 预校验，也没有识别 Mermaid 返回的错误 SVG。
- 阅读态页面不需要展示 Mermaid 的底层错误图；现有行为会把底层 parser 错误当正文内容展示，影响页面观感。

## 相关模块、接口与数据

- 前端组件：
  - `web/app/src/components/doc-collection/MarkdownView.tsx`
  - `web/app/src/components/graph-renderer/index.tsx`
  - `web/app/src/__tests__/components/graph-renderer.test.tsx`
- 页面：
  - `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`
- 数据接口：
  - `GET /api/v1/projects/:id/space/profile-card?lang=zh`
  - `GET /api/v1/projects/:id/space/profile-card?lang=en`

## 受影响上下游

- 上游：Profile Card 生成内容、用户上传或编辑的 Markdown。
- 下游：codeset 详情页、Space Markdown 预览、Agent 报告、文档集合预览等所有复用 `MarkdownView` 的阅读场景。
