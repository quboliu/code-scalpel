# 验证记录

## 自动化验证

- `npm run test -- src/__tests__/codesets/ua-cards-zoom-expand.test.ts`
  - 结果：通过，1 个测试文件、1 个测试用例。
  - 覆盖：非 package、无起点 zoom、阈值以下、zoom-out、zoom 不变、已全展开、有效 zoom-in。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run build`
  - 结果：通过。
  - 备注：构建输出包含仓库既有 ESLint warning，本任务未新增阻断错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：通过，`codescalpel-frontend` 已重建并启动。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：`frontend` 服务为 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：`HTTP/1.1 200 OK`。

## 症状级验证

使用 `frontend-verify` 对真实 3000 页面验证：

- 路径：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 操作：进入 Cards，点击第一个 layer，再点击第一个 package `pkg/exporter`，在文件节点中心模拟 Ctrl+wheel 放大。
- 观察：
  - 放大前：13 个文件节点、0 个符号节点，包详情一跳关系数 12。
  - 放大触发展开后：fit view 回看为 13 个文件节点、8 个符号节点，包详情一跳关系数 26。
  - Console error：0。
  - 截图：`/tmp/ua-cards-zoom-expand-parity.png`。

验证中修正过两个脚本层问题：

- 第一次 DOM 选择器用 CSS module 类名子串，生产 class 不保留 `fileCard`，改用 React Flow 节点类型 class。
- 第二次一次性放大到 scale 2 后触发 React Flow 可视区域虚拟渲染，当前视口节点计数变 0；最终用小步放大并 fit view 回看确认展开状态持久存在。
