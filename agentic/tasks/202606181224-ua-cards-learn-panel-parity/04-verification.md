# 验证记录

## 自动化验证

- `npm run test -- src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx src/__tests__/codesets/ua-cards-tour-highlight.test.tsx`
  - 结果：通过，2 个测试文件、3 个测试用例。
  - 覆盖：tour step 派生、引用组件排序、active tour UI、dots、reference pill reveal、最后一步 Finish、旧 tour highlight 状态。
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
- 操作：进入 Cards，点击学习模式，启动导览，跳到最后一个 dot，点击引用组件。
- 观察：
  - 未开始状态：显示 8 个步骤。
  - 启动后：显示 8 个 dots、4 个引用组件、Next 按钮。
  - 最后一步：显示 Finish / 完成按钮。
  - 引用组件点击后：右侧信息面板定位到对应 layer。
  - Console error：0。
  - 截图：`/tmp/ua-cards-learn-panel-parity.png`。
