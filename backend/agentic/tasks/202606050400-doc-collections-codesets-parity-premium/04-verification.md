# 04 部署与验证

## 构建 / 静态检查

- `npx tsc --noEmit`：exit 0。
- `docker compose build frontend`（含 next build + lint 门禁）：Built，exit 0。
- `docker compose up -d frontend`：重启主栈 frontend。

## 症状级验证（frontend-verify，live `/doc-collections`，1440px）

| 场景 | 量化 | 结论 |
| --- | --- | --- |
| 默认 grid | `cardCount=25`、`gradientBands=0`、`uniqueHeights=[195,205]`、`hasAside=true`、来源+标签 facet 在 | **卡片密度统一**（高度方差仅 10px，原为巨大不一致）；codeset 卡「From codeset·项目」填满描述槽无空洞；左侧 facet（SOURCE 内置/codeset + TAGS 计数/色点/管理） |
| 标签 facet=MySQL(3) | `cards=3`、removable chip 在 | facet 过滤 + chip + 清除全部正确 |
| list 视图 | `gradientBands=0` | GitHub Trending 行式；切换可用 |
| 控制台 | 各场景 | CONSOLE_ERRORS=0 |

截图：`/tmp/doccol-parity-vp.png`（grid 等高）、`/tmp/doccol-tagfilter.png`、`/tmp/doccol-list.png`。改前对照用户截图（codeset 卡空洞 + 密度不一致）。

## 功能等价（不丢功能）

- DocCard：标题/摘要/标签点击/Paradigm(compact)/字数/模块/更新；置顶角标、右上 ⋮ 菜单（打开/发布/置顶/归档/删除）、hover markdown 预览 —— 全部保留（grid 截图可见 Paradigm + 标签 + ⋮）。
- codeset 卡：在 codeset 打开 + 提升为文档（hover promote）保留。
- 标签管理 Dialog 经 facet「管理」入口保留；排序新增。
- Templates 页未动。
