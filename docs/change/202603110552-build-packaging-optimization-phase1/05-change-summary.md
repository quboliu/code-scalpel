# 202603110552-build-packaging-optimization-phase1 修改说明

## 改了什么

- 为 Go 镜像构建加入 BuildKit cache mount，加速 `go mod download` 与 `go build`
- 优化 `generation-worker` Dockerfile，移除 runtime 阶段重复的 `gotip` 安装与下载
- 前端 Dockerfile 改为使用 Next.js `standalone` 产物运行
- 收紧根目录 `.dockerignore`
- 新增 `web/app/.dockerignore`

## 为什么这么改

- 当前构建慢的主要原因不是单纯编译时间，而是重复工作和无效上下文：
  - worker 把 `gotip` 下载了两次
  - frontend 没利用已开启的 standalone 输出
  - build context 带入了大量无关目录

## 改动文件

- `deployments/docker/Dockerfile.server`
- `deployments/docker/Dockerfile.worker`
- `web/app/Dockerfile`
- `.dockerignore`
- `web/app/.dockerignore`
- `docs/change/202603110552-build-packaging-optimization-phase1/*`

## 配置变更/接口变更/数据变更

- 无接口变更
- 无数据库变更
- 无部署拓扑变更
- 仅构建产物组织方式发生变化

## 是否需要回滚预案

- 需要
- 如发现 worker 工具链异常，可回滚 `Dockerfile.worker` 到原始双安装方案
- 如发现前端 standalone 运行异常，可回滚 `web/app/Dockerfile` 到原有 `npm start` + `node_modules/.next` 复制方案
- 如发现构建缺文件，可回滚 `.dockerignore` 与 `web/app/.dockerignore`

## 已知限制

- worker 的首次冷构建仍受 `gotip download` 影响，耗时不会降到很低
- 这次优化没有引入远程缓存，因此跨机器构建收益主要来自上下文和镜像精简，而不是共享缓存
