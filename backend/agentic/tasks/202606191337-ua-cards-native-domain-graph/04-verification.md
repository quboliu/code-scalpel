# 04 验证记录

## 1. 自动化测试

- `go test ./pkg/api/graph`
  - 结果：通过。
  - 覆盖：DomainGraph 204 fallback、project 授权、builder 派生 domain/flow/step。
- `npm test -- ua-cards-domain-native-adapter.test.ts ua-cards-domain-source-api.test.ts ua-cards-pathfinder-feature.test.ts ua-cards-export-menu.test.ts`
  - 结果：通过，4 个测试文件 24 个用例。
- `npm test -- ua-cards-domain-mode.test.ts ua-cards-parity-smoke.test.tsx ua-cards-learn-panel-parity.test.tsx ua-cards-mobile-controls.test.tsx`
  - 结果：通过，4 个测试文件 11 个用例。
- `npm test -- ua-cards-domain-native-adapter.test.ts ua-cards-domain-source-api.test.ts ua-cards-domain-mode.test.ts ua-cards-pathfinder-feature.test.ts ua-cards-export-menu.test.ts`
  - 结果：通过，5 个测试文件 28 个用例。
- `npm run build`
  - 结果：通过。仍有仓库既有 `react-hooks/exhaustive-deps` / `no-img-element` lint warning，未出现本任务新增 build failure。
- `git diff --check`
  - 结果：通过。

## 2. 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build server`
  - 结果：server 镜像构建成功，`codescalpel-server` healthy。
- `scripts/deploy-frontend-cached.sh`
  - 结果：frontend 镜像使用缓存依赖层构建成功，`codescalpel-frontend` 启动在 3000。
- `curl -fsS http://localhost:8080/health`
  - 结果：`{"service":"code-scalpel-api","status":"healthy"}`。
- `curl -fsS -o /tmp/code-scalpel-graph-page.html -w '%{http_code} %{size_download}\n' http://localhost:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`
  - 结果：`200 15763`。
- `GET /api/v1/projects/971fb8c1-fad7-4a8a-b181-33132db7f064/graph/domain`
  - 结果：`200`，真实 payload 为 `700` 个节点、`1173` 条边、`107` 个 layer。

## 3. 症状级前端验证

- `scripts/verify-ua-cards-parity.cjs`
  - 结果：通过。
  - 证据：Cards route 加载、画布出现、Knowledge mode 可选中节点并显示 panel、Learn tour 可启动、filter panel 未被裁切、console error 为 0。
- 自定义 Puppeteer Domain 专项：
  - 结果：通过。
  - 证据：真实 click 切换到 Domain 后渲染 `107` 个 native domain 节点、`580` 条 overview 边。
  - Domain PathFinder source 显示“领域图”，无 disabled 文案，起点/终点各 `701` 个候选项。
  - console error 为 0。

## 4. 调试发现

- 初版 native Domain overview 继续走浏览器端 ELK，面对 107 个 domain 节点和数百 overview 边时 30 秒仍不能稳定出图。
- 根因不是后端或 adapter；后端 endpoint 和 TS adapter 均能正常返回/解析 700 节点。
- 修复：native overview 使用确定性静态概览布局直接渲染；detail 小图仍走 ELK，过大 detail 使用静态兜底。
- Puppeteer 坐标 click 曾被 onboarding 弹窗遮挡；使用正确 dismissed storage 值 `ua-cards-onboarding-dismissed=1` 后真实 click 验证通过。
