# 交付总结

已确认 `deployments/docker-compose.yml` 的 `frontend` build 配置没有显式 `no_cache`；`web/app/Dockerfile` 已有 `RUN --mount=type=cache,target=/root/.npm npm ci`，因此 npm 包下载缓存可复用，但完整 deps layer 在当前多次部署中没有命中，导致镜像内 `node_modules` 仍被重新铺设。当前表现不是“每次从公网完全下载”，但仍会消耗 CPU/IO/时间。建议后续单独立项优化前端 Docker 构建链路，重点检查 BuildKit layer cache 保留策略、Node 版本与 engine warning、以及 Next build cache。
