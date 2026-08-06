# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | grep MarkdownView / files 路由 | 现状：渲染链路 + 深链支持 | 文件查看器已支持 ?path=&line= |
| 2 | Edit MarkdownView.tsx | fileLinkBase + remark linkify + a override | tsc OK |
| 3 | Edit page.tsx ProfileCardReader | 透传 fileLinkBase | — |
| 4 | npx tsc --noEmit | 类型检查 | 无新错 |
| 5 | deploy-frontend-cached.sh + frontend-verify(puppeteer) | live 验证 | 0 链接 → 排查 |
| 6 | puppeteer 诊断 DOM | 定位：file:line 在 inlineCode | 13 inlineCode refs，0 link |
| 7 | Edit：inlineCode 整段匹配也 linkify | 修因 1 | 仍 0 → 继续查 |
| 8 | grep page.tsx：两条 render 路径 | 定位：主路径漏传 fileLinkBase | 补主路径 |
| 9 | 重部署 + puppeteer | 复验 | 11 code-ref 链接、点击跳转正确文件、console 0 |

> token 走 shell env 不落盘；frontend-verify 只读观察 live，未动生产卷。CS_BASE_URL=localhost:3000。
