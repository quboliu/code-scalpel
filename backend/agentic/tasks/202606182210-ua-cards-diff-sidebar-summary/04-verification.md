# 验证记录

## 自动化验证

- `npm run test -- ua-cards-diff-summary-panel.test.tsx`
  - 结果：通过，1 个测试文件，2 个用例。
- `npx tsc --noEmit`
  - 结果：通过。
  - 备注：曾与 `next build` 并行运行导致 `.next/types` 临时缺失，单独重跑后通过。
- `npm run lint`
  - 结果：通过；仅有仓库既有 warning。
- `npm run build`
  - 结果：通过。

## 部署验证

- `scripts/deploy-frontend-cached.sh`
  - 结果：通过。
  - 依赖镜像复用：`code-scalpel-deps:e4e0e23df019434a`。
  - 前端容器已重建并启动。

## 真实浏览器验证

URL：

```text
/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards&diffFiles=pkg/agent/tool.go
```

结果：

- `ua-cards-diff-summary` 存在。
- 摘要卡进入右侧信息区首屏，量测 `rect.y=428`，viewport 高度 `920`。
- 摘要卡包含：
  - `10` 变更节点；
  - `41` 受影响节点；
  - `89` 相关关系；
  - `pkg/agent/tool.go`；
  - `Runtime agent`、`Runtime api`。
- console error：0。
- 截图：`/tmp/ua-cards-diff-sidebar-summary.png`。

## 结论

Diff 摘要已在 Cards 右侧概览信息区完成接入，并部署到 3000。
