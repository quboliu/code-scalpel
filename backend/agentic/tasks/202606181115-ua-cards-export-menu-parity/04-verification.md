# 验证记录

## 单元与类型验证

- `npm run test -- src/__tests__/codesets/ua-cards-export-menu.test.ts`
  - 通过：1 个测试文件、6 个测试通过。
  - 覆盖 CSV escape、overview/CSV、当前视图 JSON sanitization、可见图过滤、clean SVG、空可见图 `null`。
- `npx tsc --noEmit`
  - 通过。

## 构建验证

- `npm run build`
  - 通过。
  - 仅出现仓库既有 lint warning。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 成功重新构建并启动 `codescalpel-frontend`。
  - 构建过程中出现既有 Node engine warning 与 npm audit 摘要，不阻塞构建。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - `codescalpel-frontend` 状态为 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 返回 `200`。

## 真实前端冒烟

使用 `frontend-verify` Puppeteer harness 打真实 3000：

- 路径：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 操作：关闭 onboarding → 打开导出菜单 → 点击 `当前视图 JSON` → 下载到 `/tmp/ua-cards-export-downloads/code-scalpel-cards-graph.json` → 解析 JSON。
- 断言：
  - 下载文件存在且非空，大小 `6421` 字节。
  - 当前视图 JSON 包含 `8` 个节点、`6` 条边。
  - 所有边 source/target 都存在于导出节点集合，`invalidEdgeCount=0`。
  - JSON 包含 viewport，且 `viewport.zoom` 为 number。
  - `CONSOLE_ERRORS: 0`。
- 截图：`/tmp/ua-cards-export-menu-parity.png`。

## 结论

Cards ExportMenu 的 PNG/SVG/当前视图 JSON 已统一基于当前可见图语义；真实页面当前视图 JSON 下载链路可用且无 console error。
