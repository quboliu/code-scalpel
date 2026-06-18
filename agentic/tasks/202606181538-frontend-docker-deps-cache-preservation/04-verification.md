# 验证记录

## 复现验证

1. 热缓存基线：
   - 命令：`docker compose --progress=plain -f deployments/docker-compose.yml build frontend`
   - 结果：`WORKDIR`、`COPY package*.json`、`npm ci`、`npm run build` 均为 `CACHED`。

2. 添加临时源码探针后走真实部署：
   - 临时文件：`web/app/src/__cache_probe__.txt`
   - 命令：`docker compose --progress=plain -f deployments/docker-compose.yml up -d --no-deps --build frontend`
   - 结果：`npm ci` 为 `CACHED`，只有 `COPY . .` 与 Next build 重跑。

3. 删除临时探针后再次走真实部署：
   - 命令：同上。
   - 结果：`COPY package*.json` 未命中缓存，`npm ci` 重跑，耗时约 15 秒。

结论：源码变化本身不会必然导致依赖安装重跑；依赖层不稳定来自 builder layer cache 被回收或失效。npm 下载缓存仍存在，所以重跑耗时从前一次约 157 秒降到约 15 秒，但 `node_modules` 仍被重新生成。

## 实施验证

新增 cached 部署路径后执行：

- `chmod +x scripts/deploy-frontend-cached.sh`
- `scripts/deploy-frontend-cached.sh`

首次结果：

- 创建 `code-scalpel-deps:cd579568de0778e4`。
- 最终 frontend build 使用 `Dockerfile.cached`，从 deps image 复制 `node_modules`，最终 build 阶段没有 `npm ci`。
- 发现 `Dockerfile.cached` 的 `ARG FRONTEND_DEPS_IMAGE` 无默认值会产生 BuildKit warning。

修正后：

- `Dockerfile.cached` 增加默认值 `node:18-alpine`，消除 invalid default ARG warning。
- 重新运行脚本，创建当前有效 deps image：`code-scalpel-deps:e4e0e23df019434a`。
- 最终 frontend build 仍无 `npm ci`。

源码变化验证：

- 再次添加临时源码探针文件。
- 执行 `scripts/deploy-frontend-cached.sh`。
- 结果：脚本复用 `code-scalpel-deps:e4e0e23df019434a`，最终 build 日志没有 `npm ci`。
- 删除临时探针后再次运行脚本，仍无 `npm ci`，3000 回到干净源码镜像。

## 部署验证

- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：`codescalpel-frontend` 处于 `Up`，端口映射 `0.0.0.0:3000->3000/tcp`。
- `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：`HTTP/1.1 200 OK`。
- `docker image ls code-scalpel-deps`
  - 清理实验 tag 后，仅保留 `code-scalpel-deps:e4e0e23df019434a`，大小约 2.12GB。

## 静态验证

- `bash -n scripts/deploy-frontend-cached.sh`
  - 结果：通过。
- `FRONTEND_DEPS_IMAGE=code-scalpel-deps:e4e0e23df019434a docker compose -f deployments/docker-compose.yml -f deployments/docker-compose.frontend-cache.yml config --quiet`
  - 结果：通过。

## 症状级验证

使用真实浏览器打开 3000 Cards 页面：

- 路径：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 结果：8 个节点、6 条边、dashboard shell 存在。
- console error：0。
- 截图：`/tmp/frontend-cache-deploy-cards.png`。

结论：cached 部署路径不再在源码变化时执行 `npm ci`，且部署后的 3000 前端可正常渲染 Cards 页面。
