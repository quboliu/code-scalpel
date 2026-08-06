# 验证记录

## 静态验证

- `npm run test -- src/__tests__/codesets/ua-cards-domain-mode.test.ts`
  - 结果：通过。
  - 覆盖：domain overview/detail 派生、ELK layout 后节点/边不丢失、坐标为有限数、坐标相对原始静态位置发生变化。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run build`
  - 结果：通过。
  - 备注：仍有仓库既有 ESLint warning。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：成功重建并启动 `codescalpel-frontend`。
  - 备注：本次 Docker build 重新执行了 `npm ci`，输出 Node engine/audit warning，但构建成功。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：`codescalpel-frontend` 为 `Up`。
- `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：HTTP 200。

## 症状级验证

使用 `frontend-verify` 对真实 3000 前端验证：

- 打开 Cards 路由。
- 关闭 onboarding 干扰。
- 切换到 `领域`。
- 等待 ELK 后的领域节点出现。
- 验证领域总览：8 个领域节点，出现 `领域总览`。
- 记录前 4 个领域节点屏幕几何，确认 ELK 后不是原先简单网格首帧。
- 单击领域节点：仍停留总览，出现 1 个选中态。
- 双击领域节点：进入详情，显示 12 个流程节点、45 个步骤节点、`领域详情` 和 `返回领域`。
- 点击 `返回领域`：回到领域总览。
- Console error：0。
- 截图：`/tmp/ua-cards-domain-elk-layout.png`。

## 结论

ELK 布局接入后，领域模式的总览和详情仍可正常交互，且真实前端没有 console error。
