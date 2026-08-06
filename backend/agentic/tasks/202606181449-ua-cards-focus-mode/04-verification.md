# 验证记录

## 静态与单元验证

- `npm run test -- src/__tests__/codesets/ua-cards-focus-mode.test.ts src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx`
  - 结果：通过，2 个测试文件、7 个测试全部通过。
  - 覆盖：focus 一跳邻域过滤、隐藏节点不被复活、focus 节点不可见时 fail-closed、InfoPanel 基础渲染。
- `npx tsc --noEmit`
  - 初次结果：失败。原因是 `InfoPanel` 新增 `focusedNodeId` / `onToggleFocus` 后，旧测试调用未传入这两个 props。
  - 修复：将这两个 props 设为可选并提供默认值，生产路径仍传真实状态。
  - 复跑结果：通过。
- `npm run build`
  - 结果：通过。
  - 备注：构建输出仍有仓库既有 React Hooks / a11y lint warning，本任务未新增构建错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：通过，前端镜像重新构建，`codescalpel-frontend` 重启成功。
  - 观察：部署构建期间 `npm ci` 再次执行约 14 秒，说明 deps layer 仍未命中完整缓存；这属于后续 Docker 构建优化议题。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：前端容器 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：`HTTP/1.1 200 OK`。

## 浏览器症状验证

第一次浏览器脚本尝试用 `ContextAssembler` 符号结果验证节点数量收缩，失败：

```text
beforeFocus.nodes = 1
afterFocus.nodes = 1
```

根因不是功能失败，而是验证口径错误：`CardsGraphCanvas` 启用了 React Flow `onlyRenderVisibleElements`，DOM 中 `.react-flow__node` 只代表当前 viewport 附近已渲染节点，不代表当前图 slice 的全部节点。符号搜索后 viewport 自动聚焦到单个节点，导致 DOM 计数只有 1。

修正后使用 package 级搜索 `pkg/rag` 验证，路径如下：

1. 打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
2. 切到 Cards 结构模式。
3. 搜索 `pkg/rag` 并点击 package 结果。
4. 聚焦前画布渲染 12 个节点、6 条边，右侧按钮显示“聚焦”。
5. 点击 Focus。
6. focus 浮层出现，画布收窄到 1 个节点、0 条边，右侧按钮显示“取消聚焦”。
7. 点击 focus 浮层退出。
8. 画布恢复到 12 个节点、6 条边，右侧按钮恢复“聚焦”。

验证输出：

```text
UA_CARDS_FOCUS_MODE: {"picked":"包pkg/rag6 文件99%","beforeFocus":{"nodes":12,"edges":6,"banner":0,"focusText":"聚焦","title":"pkg/rag"},"afterFocus":{"nodes":1,"edges":0,"banner":1,"focusText":"取消聚焦","title":"pkg/rag"},"afterClear":{"nodes":12,"edges":6,"banner":0,"focusText":"聚焦","title":"pkg/rag"}}
CONSOLE_ERRORS: 0
```

截图：`/tmp/ua-cards-focus-mode.png`。

## 结论

本切片闭环。Cards 结构视图已具备 UA 风格 Focus mode：信息面板可切换 Focus/Unfocus，画布可收窄到当前节点的一跳邻域，并提供可退出浮层。
