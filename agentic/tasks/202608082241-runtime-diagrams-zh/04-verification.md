# 验证记录

task-id：`202608082241-runtime-diagrams-zh`

## 1. 视觉与术语审计

四张图均以英文原图作为 Image Gen edit target，并逐张检查标题、卡片、箭头、数字和技术标签。

保留的关键术语包括：`Analysis Worker`、`Generation Worker`、`Gin API`、`goroutine`、`workerLoop`、`SKIP LOCKED`、`LISTEN/NOTIFY`、`analyze-runner`、`protobuf IR`、`GOMAXPROCS`、`netpoll`、`work stealing`、`OS thread`、`execution context`。

Worker 图首版把蓝色说明中的 `Autoscale` 拼错。两次字符级修正仍失败，因此删除该说明中的冗余术语，改为“仅控制 `workerLoop goroutine` 数量，不改变容器数量”；上方正式卡片标题 `autoscale loop` 保持正确。这避免把伪术语交付给用户。

## 2. 原图不变验证

| 英文原图 | SHA-256 | 与上一任务一致 |
| --- | --- | --- |
| `01-runtime-process-map-source-verified.png` | `d80504d573b31a8f764e7af78b235dd9b8c9befa2f0bafc0431ca44fa0710a2b` | 是 |
| `01-gin-api-goroutine-model-source-verified.png` | `03d9934b62ca587dd2bd3d289e77e62a7d10b45b9eef761fd678da903fda0220` | 是 |
| `01-analysis-worker-concurrency-source-verified.png` | `40de74bad8dfa269de66d80a2c4cc11f831ec588ce740fca244adf06ccd8e70b` | 是 |
| `01-go-gmp-scheduling-source-verified.png` | `82a3d31c6cff6ff9ee953d1c027e2c0ae2614d957112ce231ca59c95fa748297` | 是 |

## 3. 中文资产

| 中文图 | SHA-256 |
| --- | --- |
| `01-runtime-process-map-source-verified-zh.png` | `8dc289149c0700bd6058c5793fc76c4a7ed7029e7f75dcac8ece04caee91d6f4` |
| `01-gin-api-goroutine-model-source-verified-zh.png` | `d1b0f0f11c4974e6f8dc5323e68fa6cf2674df470f4d6d27e00f9a4195e53018` |
| `01-analysis-worker-concurrency-source-verified-zh.png` | `21cbaee5772827aa9dd47661fa77c785557a90745d30aefa7697eeaa7fb21226` |
| `01-go-gmp-scheduling-source-verified-zh.png` | `90650e72dba576dc37e3af7ee2596d1420b95a5e0984279e8b66bf4d6acfaaca` |

四张均为 1536×1024、8-bit RGB、non-interlaced PNG，并与各自最终 Image Gen 输出逐字节一致。

## 4. 文章门禁

`verify-articles.js`：14 篇文章、5,698 行、83 个本地链接、178 个直接源码锚点，failures 为 0。

`verify-mermaid.mjs`：55 个既有 Mermaid block 全部真实解析，failures 为 0。

第 5 节专项断言：

- 四张英文图和四张中文版均各出现一次；
- 每组顺序均为英文图 → “中文版（专业术语保留英文）” → 中文图；
- 八个图片路径全部存在；
- 新增专题 Mermaid 数仍为 0；
- 四张英文图 checksum 未改变；
- 四张中文版与最终生成文件逐字节一致。

## 5. 非变更项

- 未修改 backend／frontend 产品代码；
- 未启动、停止或部署容器，未触碰 `:3000`；
- 英文原图未覆盖；
- 正式 Git 仓库只提交任务审计文档，文章和 PNG 仍位于用户指定的研究笔记目录。
