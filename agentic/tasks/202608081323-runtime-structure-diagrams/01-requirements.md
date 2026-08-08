# 需求分析：进程、线程与 goroutine 结构图

task-id：`202608081323-runtime-structure-diagrams`

## 背景

《01-业务全景与总体架构》已有容器级架构图，但容器边界仍不足以解释 OS 进程、Analyzer 子进程、Go goroutine 与 OS 线程之间的关系。用户希望以更接近运行时本质的视角补充图解，并明确要求继续使用 Image Gen。

## 目标

1. 新增全项目进程树、Gin API 并发结构、Analysis Worker 任务执行结构、Go GMP 调度模型四张图片。
2. 图中项目事实以正式源码与 Compose 为语义真相；动态线程／goroutine 结论以只读运行产物补证。
3. 每张图配套正文解释，区分项目手写结构、第三方框架行为与语言运行时机制。
4. 保留现有“API 与 Analysis Worker”的角色定义，不让新增图降低可读性。

## 非目标

- 不修改后端或前端产品代码。
- 不启动、停止、重启或部署任何容器。
- 不虚构固定线程数、goroutine 数、连接池大小或 Worker 并发数。
- 不用 Mermaid 复制同一组图片。

## 用户故事

作为准备大厂后端面试的候选人，我希望从容器下钻到进程、线程、goroutine 和子进程，能回答“一个请求／任务究竟在哪里执行、如何调度、如何隔离，以及阻塞或崩溃会影响谁”。

## 输入与输出

- 输入：正式仓库 `backend/`、`frontend/`、Compose 配置，以及不改变状态的运行时观测。
- 输出：四张源码核验 PNG、文章新增运行时章节、源码／运行产物事实账本、验证与交付记录。

## 约束与风险

- Image Gen 对密集技术文字和箭头端点可能漂移，必须逐图生成、单点修正、人工核对。
- Go GMP 属于 Go runtime 机制，不应冒充项目源码自定义调度器。
- Node.js 不能简化成“只有一个 OS 线程”；只能把 JavaScript event loop 与 runtime-managed threads 分层表达。
- 运行中的线程／goroutine 数是时间切片，不可外推成永久配置。

## 验收标准

1. 四张最终图片均保存到文章 `assets/`，正文只有图片，不附重复 Mermaid。
2. 图中每个项目节点、父子进程关系和主要箭头均能回溯到源码／Compose；动态结论有运行产物证据或明确标为 runtime-managed。
3. 文章先解释进程、线程、goroutine，再展示四张图；原 API／Worker 概念表仍保留。
4. 全系列本地链接、Markdown、剩余 Mermaid 解析门禁通过。
5. 正式仓库只提交任务文档，不混入产品代码。
