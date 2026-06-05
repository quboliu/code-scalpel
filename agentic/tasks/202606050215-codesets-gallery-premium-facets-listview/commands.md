# commands —— 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | frontend-verify shot /codesets | 改前 live 截图 | SHOT_SAVED，console error=0 |
| 2 | Explore agent | 定位页面/卡片/Project 类型/工具条 | 单文件 page.tsx，Project 字段有限 |
| 3 | ui-ux search --design-system | 设计对标参考 | dev dashboard / blue / SVG 非 emoji |
| 4 | AskUserQuestion ×2 | 选筛选布局 + 卡片风格 | 左侧 facet（HF）+ GitHub repo 卡 |
| 5 | Write page.tsx | 重写：facet 边栏 + 排序 + grid/list + GitHub 卡/行 + langColor | 成功 |
| 6 | `npx tsc --noEmit` | 类型检查 | 修 locale 类型后 exit 0 |
| 7 | `docker compose build frontend` | 重建（next build 门禁） | 见 04 |
| 8 | `docker compose up -d frontend` | 重启前端 | 见 04 |
| 9 | frontend-verify 截图（grid/list/facet 过滤/排序/窄屏） | 症状级验收 | 见 04 |
