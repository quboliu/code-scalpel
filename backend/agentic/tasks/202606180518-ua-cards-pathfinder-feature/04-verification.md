# 04 验证记录

## 静态检查

- `git diff --check`：通过，无空白错误。

## 自动化测试

- `cd web/app && npm run test -- ua-cards-pathfinder-feature ua-cards-export-menu ua-cards-command-registry`：
  - 首次执行发现测试期望排序错误；实际按 `nodeOptionLabel` 字母序，`Analyze` 应排在前面。
  - 修正测试期望后复跑通过，3 个测试文件、11 个测试通过。

覆盖点：

- 双向 BFS 最短路径。
- edgeIds 顺序与 nodeIds 路径一致。
- 无路径、同起终点返回 `null`。
- 隐藏节点不会进入可选项。
- 节点选项 label 包含 kind 和 detail。

## 构建

- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。
- `docker compose -f deployments/docker-compose.yml build frontend`：通过；仍有既有 Node engine / npm audit / React hook lint warning，非本切片新增阻塞。

## 部署

- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `HTTP/1.1 200 OK`。

## 症状级验证

使用 `frontend-verify` 在真实 3000 页面验证：

- Cards 页面正常加载。
- PathFinder 弹窗可打开。
- `ua-cards-path-from` 和 `ua-cards-path-to` 均存在。
- from/to 下拉各有 9 个 option。
- option label 显示如 `Command Line (层) · 10 包 · 12 文件`。
- Console errors：0。
- 截图：`/tmp/ua-cards-pathfinder-feature.png`。

验证中间发现 Header Path 按钮没有稳定 test id，脚本首次使用错误选择器失败；后续用按钮文本定位通过。
