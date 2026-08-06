# 验证记录

## 自动化验证

- `npm run test -- ua-cards-search-keyboard-navigation.test.tsx`
  - 首次执行失败：新增测试使用了 `toBeInTheDocument`，当前 Vitest 环境未注入 `jest-dom` matcher。
  - 修正为 `expect(...).not.toBeNull()` 后通过，结果为 1 个测试文件、6 个测试全部通过。
- `npx tsc --noEmit`
  - 首次执行同样因为 `toBeInTheDocument` 类型缺失失败。
  - 修正后通过。
- `npm run lint`
  - 通过；仅保留既有 warning，无新增 lint error。
- `npm run build`
  - 通过，Next.js 构建成功。

## 部署验证

- `scripts/deploy-frontend-cached.sh`
  - 首轮部署成功，但真实前端验证发现外部点击后搜索下拉仍未关闭。
  - 复查 DOM 命中点后确认点击位置在 `.react-flow__pane`，属于搜索框外部。
  - 根因：React Flow pane 对 `mousedown` 做了事件处理，冒泡阶段的 `document` 监听无法稳定收到事件。
- 修正后再次执行 `scripts/deploy-frontend-cached.sh`
  - 成功重建并重启 `codescalpel-frontend`。

## 症状级验证

- 使用 `frontend-verify` 在真实 3000 页面验证：
  - 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 操作：搜索框输入 `Analyze`，确认下拉出现；点击画布空白位置；检查下拉状态和查询值。
  - 结果：点击前下拉打开，候选数为 5；点击后下拉关闭，查询值仍为 `Analyze`。
  - Console error：0。
  - 截图：`/tmp/ua-cards-search-dismiss-parity.png`。

## 结论

本切片已通过单元测试、类型检查、lint、生产构建、部署和真实浏览器症状级验证。搜索下拉现在与 UA 行为一致：点击搜索容器外部会关闭候选列表，但不会清空用户输入。
