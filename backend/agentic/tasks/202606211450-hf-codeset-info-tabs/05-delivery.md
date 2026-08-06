# 交付总结

## 任务目标

将 codeset 详情页中 `catalog`、`lexicon`、`insights`、`profile`、`analysis` 五个 tab 的内层内容改为 Hugging Face 风格，同时保留全部功能、数据获取、操作和中英双语。

## 实施内容

- `catalog`：交互列表页，保留类型筛选、搜索、分页、实体选择和右侧关系详情；HF 化类型 rail、搜索栏、表格、分页、详情面板、加载/错误/空态，并补齐中英文文案。
- `lexicon`：信息表格页，保留 concept/symbol tab、scope 树、query/domain 过滤、MD/CSV 导出、项目级展开/收起、分页和 evidence 链接；HF 化 PageHeader、segmented tabs、scope rail、筛选条、表格和空态，并补齐中英文文案。
- `insights`：信息页，完整 restyle summary 数字卡、四个热点 section、跨包调用表和循环依赖列表；使用 `CardSkeleton`、`EmptyState`、`Tag`，去除金色倾向。
- `profile`：信息/操作页，保留项目读取、profile 列表、上传 pprof、自动选择、热点表；移除重复 breadcrumb，HF 化 PageHeader、profile chips、热点表和空态，热度条改为中性/红色语义色。
- `analysis`：多面板交互控制台，保留六个面板、所有 query、函数 ID 输入、方向切换、包选择和表格/列表结果；HF 化面板 rail、section cards、表格、空态和骨架。它不是大型画布或编辑器，因此没有需要保留的可视化核心；交互核心未重写。

## 功能保留确认

- Catalog：`catalogSummary`、`catalogEntities`、`entityRelations` 均保留。
- Lexicon：`lexicon.list`、导出下载 `space.content`、scope/filter/page state 均保留。
- Profile：`projects.get`、`profile.list`、`profile.upload`、`profile.hotspots` 均保留。
- Analysis：`packages`、`callHotspots`、`coupling`、`imports`、`circularDeps`、`callers`、`callees`、`complexity`、`deadCode`、`writeConflicts`、`goroutines`、`snapshots` 均保留。
- Insights：`graph.insights` 及所有原展示列表/表格均保留。

## 验证结论

已执行静态验证：

- `git diff --check` 通过。
- 目标页面无 amber/yellow/orange 主题残留搜索命中。
- 改动范围未包含 shell、共享 `_components.tsx`、其他页面或全局文件。

未运行 docker/build/npm，未 commit，符合用户约束。任务已按当前可执行范围闭环，待 reviewer build/deploy/screenshot 做最终前端症状级验证。
