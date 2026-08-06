# Docker 缓存维护需求

## 背景

在继续下一轮 Cards 视图开发前，需要确认本地 Docker 构建缓存是否过高，并按仓库 Docker 资源纪律清理无用缓存。

## 目标

- 检查 Docker 镜像、容器、volume、BuildKit cache 的占用。
- 检查根分区剩余空间。
- 只清理安全的构建缓存，不误删业务数据 volume。

## 非目标

- 不清理 Docker volume。
- 不做 `docker system prune --volumes`。
- 不改变 compose、部署脚本或运行中服务配置。

## 验收标准

- 有 Docker 空间占用巡检结果。
- 如存在可安全清理的 BuildKit cache，执行清理。
- 明确记录未清理项和原因。
