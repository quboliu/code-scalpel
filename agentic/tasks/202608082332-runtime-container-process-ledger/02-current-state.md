# 现状分析：运行时容器、二进制与进程总账

task-id：`202608082332-runtime-container-process-ledger`

## 已有内容

文章已经包含容器级架构、全项目进程概览、核心应用服务、Analysis Worker 和 Go GMP 的结构图，但尚未提供一份把“Compose service → container → entry artifact → resident process → transient child process → service consumer”贯通起来的逐项总账。

## 已核对事实

- 三份 Compose 文件默认定义 27 个服务，另有 1 个 `cli` profile 可选服务。
- 默认服务中 3 个为一次性初始化容器，因此当前稳定运行容器为 24 个。
- 部署镜像中存在 6 个项目自建原生可执行文件名：`server`、`healthcheck`、`worker`、`analyze-runner`、`code-scalpel`、`d2-renderer`。
- 当前 24 个运行中容器的最小常驻进程基线为 32；2026-08-08 的只读快照观察到 56 个进程，差额主要来自 PostgreSQL 动态 client backend。
- 跨容器之间没有父子进程关系；容器由 Docker/Compose 拉起。真正的父子关系只发生在同一容器的进程树内，例如 `worker → analyze-runner`、PostgreSQL postmaster → client backend。

## 核心缺口

读者容易把四类概念混为一谈：镜像内有多少程序、当前启动了多少容器、容器里有多少常驻进程、处理请求时会临时产生多少子进程。现有图也没有逐一回答“谁启动谁”和“最终向谁服务”。

后续复核还发现了第五类混淆：把实现技术“Gin”、接口能力“HTTP API”和项目运行角色混成“Gin API”。该叫法无法唯一指向 Compose service、container 或 process，也容易与 Gin Handler API 等通用概念混淆，因此必须统一迁移为“核心应用服务（`codescalpel-server`）”。
