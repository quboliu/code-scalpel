# 方案设计

task-id：`202608082241-runtime-diagrams-zh`

## 实施方式

使用内置 Image Gen 的 `text-localization` 编辑模式。每张英文图独立调用一次，输入本地原图，要求只替换说明性文字；不使用 CLI fallback，不覆盖英文资产。

## 术语保留规则

以下类别一律保留英文原样：

| 类别 | 示例 |
| --- | --- |
| 语言／框架／runtime | `Go`、`Gin`、`Node.js`、`JVM`、`GMP` |
| 并发与协议术语 | `goroutine`、`GOMAXPROCS`、`netpoll`、`HTTP/1.x`、`HTTP/2`、`SSE` |
| 进程／源码符号 | `workerLoop`、`analyze-runner`、`layout-forcemap`、`StartBackgroundTasks` |
| 数据与基础设施 | `PostgreSQL`、`Neo4j`、`Redis`、`MinIO`、`SKIP LOCKED`、`LISTEN/NOTIFY` |
| 工具名／命令 | `Caddy`、`Next.js`、`Hocuspocus`、`D2`、`Mermaid`、`CFR`、`mmdc` |

英文短语若本身是固定技术标签也保留，例如 `OS process`、`OS thread`、`run queue`、`work stealing`；其周边解释句翻为中文。

## 拓扑不变量

- 画布仍为 1536×1024 横向布局；
- 所有节点、卡片、分区、箭头、图标、编号和颜色保持；
- 不新增、删除或移动进程／goroutine／G／P／M；
- 不改变实线、虚线、父子关系和箭头方向；
- 不改变 snapshot 数字、配置值、时间间隔和数量范围。

## 文件与文章顺序

中文版使用 `-zh.png` 后缀，分别紧跟英文图引用插入。每组之间增加简短标签“中文版（专业术语保留英文）”。

## 验证与回滚

- 视觉审计四张图的术语、中文、结构和数字；
- checksum 确认英文原图未改变；
- `file`／`identify` 检查中文 PNG；
- 文档链接、图片顺序和 Mermaid 真实解析；
- 回滚只需删除四张 `-zh.png` 和四处中文图引用。
