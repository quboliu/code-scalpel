# 现状分析

## 当前分支与工作区

- 当前分支：`main`。
- 远端跟踪：`origin/main`。
- 当前存在一个未完成的重构任务目录：`agentic/tasks/202606250234-doccreation-source-project-reference-layout/`。该目录属于后续 source project reference 拆分切片，不属于本次重部署验证。

## 相关部署入口

- 主 compose 文件：`deployments/docker-compose.yml`。
- 前端服务：`frontend`，对外端口 `3000`。
- API 服务：`server`，对外端口 `8080`。
- 持久数据：`deployments/.data/*`，本轮保留。

## 已知历史情况

之前已做过一次重构后浏览器冒烟验证，记录在 `agentic/tasks/202606250209-post-refactor-browser-smoke/`。那次验证之后又发生了新的重构提交，因此需要按当前状态再做一轮。

## 关键观察点

- `docker compose ps` 中关键服务是否 `Up` / `healthy`。
- `/health` 与 `/ready` 是否正常返回。
- 前端是否能真实渲染核心页面。
- 浏览器 console 是否出现 error。
- 服务日志是否出现 `panic`、`fatal`、`exception`、`traceback`、`error` 等高风险关键字。
