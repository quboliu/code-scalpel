# 验证记录

## 静态与单元验证

- `npm run test -- src/__tests__/codesets/ua-cards-domain-mode.test.ts`
  - 结果：通过，4 个测试全部通过。
  - 覆盖：领域总览/详情建图、ELK 布局、筛选联动、reveal pinned package/file、symbol 代理到 file step 选中。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run build`
  - 结果：通过。
  - 备注：输出仍有仓库既有 React Hooks / a11y lint warning，本任务未新增构建错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：通过，前端镜像重新构建，`codescalpel-frontend` 重启成功。
  - 观察：部署构建期间 `npm ci` 实际执行约 17 秒，复用了 npm cache mount 但没有命中完整 deps layer；这属于后续 Docker 构建优化议题。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：前端容器 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：`HTTP/1.1 200 OK`。

## 浏览器症状验证

通过 `frontend-verify` 在真实 3000 前端执行以下路径：

1. 打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
2. 切换到 Cards 的“领域”模式。
3. 初始领域总览渲染 8 个 domain 节点。
4. 在搜索框输入 `ContextAssembler`。
5. 点击搜索结果 `Struct ContextAssembler`。
6. 领域画布自动进入领域详情，渲染 12 个 flow、45 个 step。
7. 领域详情中出现 1 个选中态节点，作为符号所在文件 `context.go` 的 step 代理。
8. 右侧信息栏同步显示 `context.go`。

验证输出：

```text
UA_CARDS_DOMAIN_REVEAL_PARITY: {"before":{"domains":8,"flows":0,"steps":0,"selected":0},"picked":{"query":"ContextAssembler","clicked":true,"picked":"StructContextAssembler/tmp/job-01d1c0cd-15f4-478f-bf5f-0ec38aff3abb-1281584638/source/pkg/rag/context.go · 聚合99%"},"after":{"domains":0,"flows":12,"steps":45,"selected":1,"badge":"领域详情Shared Packages","sidebarTitle":"context.go"}}
CONSOLE_ERRORS: 0
```

截图：`/tmp/ua-cards-domain-reveal-parity.png`。

## 结论

本切片闭环。Cards 领域模式现在能跟随搜索/reveal 自动进入对应领域详情，并在没有符号级领域节点的情况下，用文件 step 作为符号选中的代理展示。
