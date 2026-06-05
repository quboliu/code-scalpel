# 04 部署与验证

## 构建 / 静态检查

- `npx tsc --noEmit`：exit 0（含 feed memo / FeedEntry 类型 / 新组件）。
- `docker compose build frontend`（含 `next build` 门禁）：Built，exit 0（与 diagram 任务合批）。
- `docker compose up -d frontend`：重启主栈 frontend。

## 症状级验证（frontend-verify，live `/doc-collections` 文章视图）

测试账号 admin 实有 codeset markdown 文件，验证有效：

| 场景 | 量化 | 结论 |
| --- | --- | --- |
| 默认（来源=全部） | `cardCount=25`、`hasSourceDropdown=true`、`codesetBadgeCount=15`、`gradientBands=0` | codeset 卡与内置文档**同款图标块卡**混排同一网格；工具条出现「Source」下拉；按 updated_at 倒序（codeset Jun4 在前，内置 Jun2 在后） |
| 来源=来自 codeset | `total=15, withCodeset=15, withBuiltinSignals=0` | 仅 codeset 卡 |
| 来源=内置文档 | `total=10, withCodeset=0` | 仅内置文档 |
| 控制台 | 各场景 | CONSOLE_ERRORS=0 |

截图：
- `/tmp/doc-collections-merged-after.png`：codeset 卡 = FolderGit2 图标块 + 文件名 + `codeset`+项目名来源徽标 + 日期/markdown 页脚；内置卡 = emoji 图标块 + 标题 + 摘要 + tags + Paradigm + 字数。两类同款外壳、混排。
- `/tmp/doc-collections-filter-codeset.png`：来源筛选「From codeset」高亮，全 codeset 卡；hover 卡显示 promote（UploadCloud）按钮。

## 功能等价（不丢功能）

- codeset 文件「在 codeset 中打开」（点卡）、「提升为文档」（promote，markdown，hover 出现）均保留并可用。
- 内置文档卡 DocCard 全部行为（置顶/菜单/发布/标签/范式/hover 预览）未受影响。
- 标签筛选生效时 codeset 文件正确不参与（无 tags）。
- 旧紧凑小卡 `SpaceFilesSection` 已被取代移除，无残留。
