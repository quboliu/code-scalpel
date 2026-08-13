# 方案设计：运行时容器、二进制与进程总账

task-id：`202608082332-runtime-container-process-ledger`

## 写作方案

在文章第 5.2 节后新增“容器、二进制与进程总账”子章节，采用四层口径：

1. Compose service / container：部署和隔离边界。
2. entry artifact / binary：镜像内可执行入口及项目自建产物。
3. resident process：容器稳定运行时的常驻进程。
4. transient child process：健康检查、请求或 Job 执行期间临时出现的进程。

## 表达载体

- 图一：运行时数量总览与容器分组，帮助读者先建立全局数量感。
- 图二：启动关系和服务关系图，严格区分“父子进程”“网络调用”“队列消费”。
- 表一：四种计数口径与准确答案。
- 表二：24 个常驻容器逐项总账。
- 表三：同容器内真正的父子进程关系。
- 表四：进程服务对象与调用方向。

图片只承担结构理解，不承载完整精确清单；表格和源码锚点为最终事实来源。

## 术语分层

| 层次 | 统一名称 | 使用边界 |
| --- | --- | --- |
| 项目角色 | 核心应用服务 | 正文描述其业务职责、在线请求链路和与 Worker 的边界 |
| Compose service | `server` | 讨论 Compose 拓扑时使用 |
| container | `codescalpel-server` | 讨论容器隔离、部署和运行实例时使用 |
| process | `/app/server` | 讨论 PID、线程、goroutine 和父子进程时使用 |
| 接口能力 | HTTP API、`/api/v1` | 只讨论路由、契约和协议时使用 |
| 实现技术 | Gin + `net/http` | 只讨论 HTTP server、router、middleware、Context 和 Handler 时使用 |

图与正文都遵守同一分层；不再用“API”或“Gin API”代称具体运行实体。

## 风险与控制

- 动态进程数会变化：同时给出“最小常驻基线”和带时间戳的观察快照。
- 二进制一词有歧义：单独给出“项目自建原生可执行文件”口径，不把镜像中所有第三方 OS 程序混入。
- Compose `depends_on` 易被误解：显式说明它只影响启动顺序/健康条件，不构成 OS 父子关系。
- 图中文字可能失真：生成后目视校对；精确名称和数字仍以正文表格为准。

## 验证方案

- 用 `docker compose config --services`、Dockerfile/CMD/ENTRYPOINT、入口脚本和 `docker top` 交叉核对。
- 运行文章专项脚本检查 Markdown 图片链接和禁止的 Mermaid 重复图。
- 检查图片尺寸、文件类型和文章 diff。
