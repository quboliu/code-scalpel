# 验证记录

## 单元测试

命令：

```bash
npm run test -- src/__tests__/codesets/ua-cards-tour-highlight.test.tsx
```

结果：

- 通过，1 个测试文件、1 个测试通过。
- 覆盖 `useCardsTour` 独立返回 `tourHighlightedNodeIds`，并确认 `goTourStep(1)` 聚焦对应 layer node。

## 类型检查

命令：

```bash
npx tsc --noEmit
```

结果：通过。

## 生产构建

命令：

```bash
npm run build
```

结果：

- 通过。
- 构建仍有仓库既有 lint warning，本任务未新增相关 warning。

## 部署

命令：

```bash
docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend
docker compose -f deployments/docker-compose.yml ps frontend
curl -fsS -o /dev/null -w '%{http_code}\n' 'http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards'
```

结果：

- 前端镜像重建成功。
- `codescalpel-frontend` 状态为 `Up`。
- Cards 路由返回 `200`。

## 真实浏览器验证

使用 `frontend-verify` 的 `withPage` 打真实 3000 页面。

第一次验证：

- 进入 Cards，切到学习模式，点击开始导览，点击下一步。
- `tourHitCount=1`。
- 浮层从 `Shared Packages` 切到 `Runtime api`。
- `CONSOLE_ERRORS: 0`。
- 截图被首次 Onboarding 遮住，因此不作为最终视觉截图。

第二次验证：

- 预设 `localStorage.ua-cards-onboarding-dismissed=1` 后重跑。
- `onboardingVisible=false`。
- `tourHitCount=1`。
- 浮层显示 `定位导览节点: Runtime api`。
- `CONSOLE_ERRORS: 0`。
- 截图：`/tmp/ua-cards-tour-highlight-parity.png`。
