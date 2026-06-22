# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `gh auth switch --user quboliu` + `gh issue list` | 切 gh 账户、拿主线 backlog | 切换成功；开放 issue #44 #47（ready-for-agent）|
| 2 | Explore agent ×3（并行只读）| 摸清 profile-card：前端渲染 / 后端生成链路 / 三武器能力 | 三路结论交叉印证，落入 `02-current-state.md` |
| 3 | `WebFetch zread.ai/nginx/docker-nginx` | 抓 zread 标杆页 | **403 Forbidden**（站点挡爬）|
| 4 | `WebFetch codewiki.google/...` | 抓 Google Code Wiki 标杆页 | SPA 空壳，仅 "Code Wiki" 标题 |
| 5 | `WebSearch` zread 结构特性 | 旁证 zread 结构 | 智谱 GLM、右侧 TOC、文件树、读源码、AI Q&A |
| 6 | `WebSearch` Google Code Wiki 结构 | 旁证 codewiki 结构 | Gemini，自动架构/类/时序图，随 commit 重生成 |
| 7 | `WebSearch` DeepWiki/zread 结构+mermaid | 旁证范式骨架 | DeepWiki 标准 section 模板 + Mermaid 图 |

> 说明：两个标杆站直抓均被挡（403 / SPA），结构事实改由多源 WebSearch 佐证，已在 `03-design.md` 文末列来源。纯查看命令省略。
