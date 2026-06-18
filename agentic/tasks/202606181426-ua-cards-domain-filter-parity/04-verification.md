# 验证记录

## 静态与单元验证

- `npm run test -- src/__tests__/codesets/ua-cards-domain-mode.test.ts`
  - 结果：通过，3 个测试全部通过。
  - 覆盖：领域总览/详情建图、ELK 布局、Cards 既有筛选在领域模式中的联动。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run build`
  - 结果：通过。
  - 备注：构建输出存在仓库既有 React Hooks / a11y lint warning，本任务未新增相关 warning。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：通过，`codescalpel-frontend` 已重新构建并启动。
  - 观察：前端 Dockerfile 使用 `RUN --mount=type=cache,target=/root/.npm npm ci`，npm 下载缓存会复用；如果 Docker layer 未命中，`npm ci` 仍会重新生成镜像内 `node_modules`，这属于后续可优化项，不影响本次功能。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：前端容器 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：`HTTP/1.1 200 OK`。

## 浏览器症状验证

通过 `frontend-verify` 在真实 3000 前端执行 Cards 领域模式筛选路径：

1. 打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
2. 切换到 Cards 的“领域”模式。
3. 领域总览初始状态渲染 8 个领域节点。
4. 关闭“包”筛选后，领域节点变为 0，边也变为 0。
5. 恢复“包”筛选，双击进入领域详情。
6. 领域详情初始状态渲染 12 个 flow 节点、45 个 step 节点、45 条边。
7. 关闭“文件”筛选后，保留 12 个 flow 节点，step 节点变为 0，边变为 0。
8. 恢复“文件”筛选后，step 节点恢复为 45。

验证输出：

```text
UA_CARDS_DOMAIN_FILTER_PARITY: {"overview":{"domains":8,"flows":0,"steps":0,"edges":0},"afterPackageOff":{"domains":0,"edges":0},"detailBeforeFileOff":{"domains":0,"flows":12,"steps":45,"edges":45},"detailAfterFileOff":{"flows":12,"steps":0,"edges":0},"finalState":{"flows":12,"steps":45,"edges":45}}
CONSOLE_ERRORS: 0
```

截图：`/tmp/ua-cards-domain-filter-parity.png`。

## 结论

本切片闭环。Cards 领域模式现在复用既有筛选状态，package/file/layer/complexity/edge category 不再只作用于结构视图；部署到 3000 后的浏览器症状验证通过。
