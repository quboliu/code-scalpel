# 方案设计：进程、线程与 goroutine 结构图

task-id：`202608081323-runtime-structure-diagrams`

## 方案比较

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| 一张超级运行时图 | 全部内容在一屏 | 文字密、箭头易错，面试复习难定位 | 不采用 |
| 四张互补图 | 每张只回答一个问题，可逐条验真 | 图片数量较多 | 采用 |
| Mermaid＋PNG 双份 | 可编辑且有视觉版 | 重复、易漂移，违背用户要求 | 不采用 |

## 最终图组

1. **全项目进程树**：容器 → 主进程 → 子进程；突出地址空间、IPC 和故障域，不重复存储数据流全景。
2. **Gin API 并发结构**：Caddy／Next BFF 到 Gin，`net/http`／Gin 请求 goroutine、middleware／handler、SSE、连接池与 netpoll／GMP 边界。
3. **Analysis Worker 任务执行**：Worker process、可配置并发 goroutine、PostgreSQL claim、Analyzer subprocess、IR 校验、Neo4j／MinIO 与状态回写。
4. **Go GMP 调度模型**：G、P、M、run queue、netpoll、blocking syscall、GC；明确为 Go runtime 机制，并说明它同时支撑 API 和 Worker。

## 视觉与事实规则

- 每张图单独调用内置 Image Gen；不使用 CLI fallback。
- 浅色、横向、与现有容器图一致的蓝青技术信息图风格。
- 图中文字以英文技术名为主，正文用新加坡中文解释，降低 Image Gen 中文错字风险。
- 实线＝项目源码／Compose；虚线边框或浅灰注记＝Go／Node runtime 机制；观测值使用“snapshot”标签。
- 不画未经证实的固定数量；配置项写 `N (configured)`，runtime 内部写 `runtime-managed`。
- 每图先建立允许节点／允许箭头清单；生成后只做单点 edit，连续错误则减少连线而不编造。

## 文章结构

在现有 5.1 后新增：

- `5.2 从容器继续下钻：进程、线程与 goroutine`
- `5.2.1 全项目进程树`
- `5.2.2 Gin API 并发结构`
- `5.2.3 Analysis Worker 任务执行结构`
- `5.2.4 Go GMP 调度模型`
- 原 5.2 顺延为 `5.3 为什么 API 与 Analysis Worker 要分进程`

## 实施切片

1. 静态取证：逐图建立源码账本。
2. 动态取证：只读检查容器进程、线程和可用 profile；不改变运行状态。
3. 图一至图四分别生成、复核、必要时定向编辑。
4. 复制最终资产、回写正文并清理未引用候选图。
5. 跑文档门禁，完成任务文档、Git 提交与普通推送。

## 回滚

文章和图片位于研究笔记目录，可通过删除新增小节和四个明确文件回滚；正式仓库只含任务审计文档，不影响运行系统。

## 验证方案

- 节点／箭头逐项与事实账本对照。
- `file`、`identify`、checksum 验证图片资产。
- 本地链接与 Markdown 静态检查。
- 剩余 Mermaid 真实解析。
- Git whitespace、提交范围、HEAD／origin 一致性检查。
