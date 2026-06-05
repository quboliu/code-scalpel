# 04 部署与验证

## 构建 / 静态检查

- `npx tsc --noEmit`：修 `locale: string`→`Locale`、移除 CodesetCard 未用 `zh` 后 exit 0。
- `docker compose build frontend`（含 `next build` + lint 门禁）：Built，exit 0。
- `docker compose up -d frontend`：重启主栈 frontend。

## 症状级验证（frontend-verify，live `/codesets`，桌面宽 1500px）

| 场景 | 量化 | 结论 |
| --- | --- | --- |
| 默认 grid | `gradientBands=0`、`langDots=14`、sort 存在 | GitHub repo 风卡（repo 图标 + 名称 + 语言色点元信息排），**无彩虹色条**；左侧 facet 边栏 LANGUAGE/VISIBILITY/SOURCE 各项带计数 + 色点 + 勾选框 |
| list 视图 | `rows` 全量、`gradientBands=0` | GitHub Trending 行式（图标+名称+Private 徽标+描述+右侧 语言色点·来源·更新）；列表切换持久 localStorage |
| 语言 facet=python | 头部「1 / 7 projects」、仅 fastapi 卡、出现 `python ×` chip + Clear all | facet 多选过滤 + 计数 + 可移除 chip 正确 |
| 控制台 | 各场景 | CONSOLE_ERRORS=0 |

截图：`/tmp/codesets-after-grid.png`、`/tmp/codesets-after-list.png`、`/tmp/codesets-after-facet.png`。改前对照 `/tmp/codesets-before.png`（彩虹顶条 + emoji）。

## 功能等价 / 保留项

- 失败态、空态（含 0 项时 New 引导）、加载骨架、New Codeset 入口、卡片可点进 `/codesets/{id}` 均保留。
- 语言色点采用 GitHub linguist 配色；emoji 全部替换为 SVG（FolderGit2 等），符合设计规范。
- 响应式：facet 边栏 lg+ 固定列；窄屏经「筛选」按钮折叠面板（`hidden lg:block` + `lg:hidden` 折叠面板）。
