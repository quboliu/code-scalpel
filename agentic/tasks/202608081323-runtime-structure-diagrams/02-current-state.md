# 现状分析：进程、线程与 goroutine 结构图

task-id：`202608081323-runtime-structure-diagrams`

## 当前文章结构

- 第 5 节已有当前容器级架构 PNG。
- 5.1 解释 Hocuspocus 内部回调和辅助进程边界。
- 5.2 已先定义 API 与 Analysis Worker，再解释为何分进程。
- 第 6 节进入 API 模块化单体。

## 当前缺口

1. 容器图没有表达“一个容器内主进程与 Analyzer 子进程”的父子关系。
2. 没有表达 Gin handler 与 middleware 在同一请求 goroutine 上执行。
3. 没有表达 Analysis Worker 的并发 loop、任务 claim、子进程调用与结果写回边界。
4. 没有把 goroutine、OS thread 和 CPU 执行资源之间的 GMP 映射讲清楚。
5. 没有明确区分源码可证事实、runtime 通用机制和观测时刻的动态状态。

## 已知事实基线

- 容器级连线与服务职责沿用上一任务的 `04-edge-ledger.md`，但本任务会重新核对涉及进程／并发的源码。
- API 是 `codescalpel-server :8080`；Analysis Worker 是各语言独立 Worker 容器，不是 API 进程中的 goroutine。
- Worker 容器内运行 analyzer subprocess；具体创建位置、生命周期和并发上限需在本任务核验。
- Next.js 与 Hocuspocus 是 Node.js 进程；不能从“单 JS event loop”推导为单 OS thread。

## 取证后的关键修正

- Hocuspocus 当前确实呈现 `npm start → node index.js` 两级父子进程；Next.js entrypoint 使用 `exec node server.js`，不保留 shell 父进程。
- 当前生产 Compose 为所有 Analysis Worker 配置 `SANDBOX_MODE=subprocess`，主进程会按 Job 启动 `analyze-runner`；Java／TypeScript／Joern 路线还会继续 fork 语言引擎。
- Generation Worker 只是复用 `worker` binary，入口分支是 `mode=generation`，不启动 Analysis Worker pool 或 analyze-runner。
- 当前空闲运行快照中 API 为 13 OS threads／18 goroutines，Worker 大致为 9–11 OS threads／15–16 goroutines；这些只用于证明“多对多且动态”，不写进最终图作为固定数量。

## 影响范围

- 文章：`研究笔记/大厂后端面试-源码级深度剖析/01-业务全景与总体架构.md`。
- 图片：同目录 `assets/` 下新增四个版本化 PNG。
- 正式仓库：只新增本任务审计文档，并补齐上一任务尚未提交的推送闭环记录。
