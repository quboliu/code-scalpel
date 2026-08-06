# 现状分析

## 关键观察

前一轮诊断只证明了“同一代码状态连续 build”可以命中缓存。后续真实部署暴露了更细的问题：

- 功能部署时，`npm ci` 重跑并耗时约 157 秒。
- 随后立即 build，所有层均 `CACHED`。
- 添加临时源码探针文件 `web/app/src/__cache_probe__.txt` 后，执行真实 `up --build`，`npm ci` 命中 `CACHED`，只有 `COPY . .` 和 `npm run build` 重跑。
- 删除临时探针文件并再次执行真实 `up --build`，`COPY package*.json` 未命中缓存，`npm ci` 重跑，耗时约 15 秒。

## 结论

源码变化本身不会必然导致 `npm ci` 重跑；真正问题是 BuildKit builder layer cache 在缓存压力下不稳定，依赖层可能在两次部署之间被回收。因为 `/root/.npm` cache mount 仍存在，重跑时下载成本较低，但 `node_modules` 解包、校验和安装仍会重复发生。

## 当前 Dockerfile 状态

`web/app/Dockerfile` 的默认结构是合理的：

- `COPY package*.json ./`
- `RUN --mount=type=cache,target=/root/.npm npm ci`
- `COPY . .`
- `RUN --mount=type=cache,target=/root/.npm npm run build`

但这个方案依赖 builder layer cache，而 builder cache 是可回收资源。当前 `docker builder du` 曾显示缓存总量超过 30GB，daemon GC 默认保留 20GB，因此大层被回收是合理推断。

## 影响

- 默认 compose 仍可用，但部署耗时不稳定。
- npm 下载缓存降低了流量，但不能避免 `node_modules` 重新生成。
- 依赖层体积较大，继续只依赖 builder cache 会在高频迭代时反复抖动。
