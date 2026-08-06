# 交付总结

本任务已闭环完成。

## 需求分析摘要

用户质疑前端部署时反复安装依赖是否合理。真实部署日志证明，默认 builder cache 路径下 `npm ci` 会因为依赖层缓存被回收或失效而重跑，耗时从 15 秒到 157 秒不等。

## 现状分析摘要

`web/app/Dockerfile` 的 COPY 顺序本身正确，源码变化不必然导致依赖层失效。但依赖层只存在于可回收的 BuildKit builder cache 中，在当前 builder cache 总量较大的情况下不能稳定保留。

## 设计方案摘要

保留默认 compose 路径不变，新增 cached 前端部署路径：

- `web/app/Dockerfile.cached` 从外部 deps image 复制 `node_modules`。
- `deployments/docker-compose.frontend-cache.yml` 覆盖 frontend 的 dockerfile 和 `FRONTEND_DEPS_IMAGE` build arg。
- `scripts/deploy-frontend-cached.sh` 根据 `package.json`、`package-lock.json`、Dockerfile 计算 hash，构建或复用 `code-scalpel-deps:<hash>`，再部署 frontend。

## 实施内容

- 新增 `web/app/Dockerfile.cached`。
- 新增 `deployments/docker-compose.frontend-cache.yml`。
- 新增 `scripts/deploy-frontend-cached.sh` 并设置执行权限。
- 复现实验中添加和删除的临时探针文件均已清理，未进入提交。
- 清理实验 deps image `code-scalpel-deps:cd579568de0778e4`，仅保留当前有效 `code-scalpel-deps:e4e0e23df019434a`。

## 验证结果

- cached 脚本首次可创建 deps image。
- cached 脚本后续源码变化部署不出现 `npm ci`。
- 3000 前端已通过 cached 脚本部署。
- HTTP 可达：`HTTP/1.1 200 OK`。
- 真实浏览器 Cards 冒烟：8 节点、6 边、console error 0。
- 脚本语法检查和 compose override 配置检查均通过。

## 闭环结论

前端部署不再必须依赖易被回收的 builder layer cache。后续前端部署应优先使用：

```bash
scripts/deploy-frontend-cached.sh
```

默认 compose 路径仍保留作为回退。

## 后续事项

- 当前仍有 Node 18 engine warning，建议后续单独评估升级到 Node 20/22。
- 如果 lockfile 频繁变化，需要增加旧 `code-scalpel-deps:*` 镜像的有界清理策略。
