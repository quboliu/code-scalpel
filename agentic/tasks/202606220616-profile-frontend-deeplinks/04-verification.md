# 04 验证

## 一、类型检查
`npx tsc --noEmit`：MarkdownView.tsx / codesets/[id]/page.tsx 无新错（仅既有 ua-cards 测试报错，与本切片无关、不阻 next build）。

## 二、症状级 live 验证（puppeteer，frontend-verify skill）

目标：dogfood codeset 详情页 profile。多轮迭代抓出两个真问题：
1. **file:line 多在内联代码里**：原 linkifier 跳过 inlineCode → 0 链接。修：inlineCode 整段匹配 file:line 时包成链接（fenced code 块仍跳过）。
2. **ProfileCardReader 两条 render 路径**：带大纲侧栏的主路径（实际渲染）漏传 fileLinkBase。修：主路径 MarkdownView 补 fileLinkBase。

最终 live 实测（http://localhost:3000/codesets/971fb8c1.../，profile 渲染后）：
- **a.code-ref 链接 = 11**；`a[href*="/files?"]` = 11；markdown 容器内链接数 = 11。
- 内联代码 `pkg/analyzer/typescript/analyzer.go:57-98` 等 → `<a class="code-ref" href="/codesets/.../files?path=...&line=...">`；fenced ```go 块内的 `// pkg/...:33-57` **未** linkify（parentTag PRE，正确不动块内代码）。
- **点击导航**：CLICK href = `/codesets/971fb8c1.../files?path=pkg%2Fanalyzer%2Ftypescript%2Fanalyzer.go&line=57`，点击后 URL 跳到该地址，Files tab 打开 `pkg/analyzer/typescript/analyzer.go`（截图 02 breadcrumb 坐实）。SPA 导航（next/link）。
- **console error = 0**。

截图：`screenshots/01-profile-overview.png`（profile 门面）、`02-fileviewer-after-click.png`（点击后文件查看器）。

## 三、遗留
文件查看器打开了正确文件，但截图显示停在 Ln 1（未滚到 line 57）。`line=57` 参数已正确传入 URL；滚动/高亮到行是文件查看器既有能力（非本切片产出），如需可另查其 line 消费时序。
