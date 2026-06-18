# 需求分析

## 背景

用户提出前端部署时依赖安装反复执行会浪费流量、空间和时间。前一轮诊断证明“无源码变化的连续 build”可以命中缓存；但在后续真实功能部署中，`docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` 在仅前端源码变化、`package*.json` 未变化的情况下仍重新执行 `npm ci`，耗时约 157 秒。

这说明实际部署路径仍存在依赖层缓存不稳定问题，必须重新诊断并修复。

## 目标

- 复现并解释“源码变化后 `npm ci` 重跑”的真实根因。
- 让前端源码变化但 `package*.json` 未变化时，部署不重复执行完整依赖安装。
- 保留生产镜像的可重复构建和现有 3000 部署能力。
- 不删除业务数据卷，不做高风险全局清理。

## 非目标

- 不迁移包管理器。
- 不处理 npm audit 漏洞。
- 不在本任务中重构前端业务代码。
- 不改变 Cards 功能行为。

## 用户故事

- 作为持续迭代前端的开发者，我希望改一个前端文件后部署不再等待 2 到 3 分钟的 `npm ci`。
- 作为维护者，我希望依赖安装缓存稳定且可解释，而不是偶尔命中、偶尔重跑。

## 输入输出

- 输入：`web/app/Dockerfile`、`deployments/docker-compose.yml`、Docker BuildKit cache 行为、前端 package lock 状态。
- 输出：稳定的部署构建策略，以及可验证的构建日志证据。

## 影响范围

- 前端 Docker 构建。
- 3000 部署命令或辅助脚本。
- Docker builder cache / image cache。

## 约束

- 必须遵守 Docker 资源约束，不能 `docker system prune --volumes`。
- 不能依赖宿主机 `node_modules` 进入镜像。
- 需要保留现有 compose 兼容路径，避免系统启动受影响。
- 变更若触及 Dockerfile / compose / 部署脚本，按 P 级处理。

## 风险

- 缓存策略错误可能复用旧依赖。
- 依赖镜像策略可能增加本地镜像数量和磁盘占用。
- 动态 build arg 或脚本可能影响后续自动化部署一致性。

## 验收

- 复现源码变化后现有部署路径的 `npm ci` 重跑问题。
- 实施后，在 `package*.json` 未变化但源码变化的情况下，依赖安装不重跑或显著跳过。
- 前端生产 build 通过。
- 3000 Cards 页面可访问并通过基础冒烟。
- 文档明确记录根因、风险、回滚和后续维护方式。
