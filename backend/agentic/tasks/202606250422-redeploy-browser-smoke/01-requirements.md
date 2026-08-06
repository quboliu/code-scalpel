# 需求分析

## 背景

上一轮已完成 `doccreation` 后端重构并推送到 `main`，但主栈容器仍是更早时间构建的镜像。继续重构前，需要把最新提交部署进真实运行栈，并用浏览器症状级验证确认关键页面没有明显回归。

## 目标

- 将当前 `main` 最新提交重新构建并部署到主栈 `server` / `frontend`。
- 验证 `server` 健康状态与 `frontend` 运行状态。
- 使用真实 Chromium + Puppeteer 对关键页面做冒烟验证，收集 console error 和截图证据。
- 不修改业务代码、不处理已知依赖漏洞告警。

## 非目标

- 不做全量 compose 重建；已知全量栈会被 `joern_cache:latest` 缺失或不可拉取阻塞。
- 不修复 Dependabot 漏洞告警。
- 不做新功能开发或前端 UI 调整。
- 不修改数据库 schema。

## 用户故事

作为维护者，我希望在继续深层重构前，先确认最新后端重构已经真实部署，并且浏览器里核心页面仍能加载、无 console error，避免长期只凭单测和 build 判断系统健康。

## 影响范围

- Docker 主栈的 `server` / `frontend` 容器会被重建并重启。
- 真实浏览器会访问 live 前端 `http://192.168.67.3:3000`。
- 仓库只新增任务记录文档。

## 约束

- 凭证只通过 shell 环境变量使用，不落盘。
- Puppeteer 验证必须打真实 endpoint，不 mock。
- 验证命令和失败命令必须记录到 `commands.md`。

## 风险

- 镜像构建可能受 Docker 缓存、网络或磁盘影响失败。
- 浏览器验证可能暴露已有页面问题，需要区分本轮重构回归和既有问题。
- 推送任务文档时仍会出现已知 Dependabot 漏洞告警，本轮不处理。

## 验收标准

- `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server frontend` 成功。
- `docker compose -f deployments/docker-compose.yml ps server frontend` 显示 `server` healthy、`frontend` Up。
- Puppeteer 冒烟覆盖 `/`、`/workbench/doc`、`/workbench/draw`、`/codesets`、`/codesets/new`，console error 数为 0。
- 任务文档提交并推送。
