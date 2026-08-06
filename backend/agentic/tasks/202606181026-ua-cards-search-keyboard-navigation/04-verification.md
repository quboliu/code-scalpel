# 验证记录

## 单元测试

- `npm run test -- src/__tests__/codesets/ua-cards-search-keyboard-navigation.test.tsx src/__tests__/codesets/ua-cards-search-mode.test.ts`
  - 结果：通过，2 个测试文件，8 个用例。
  - 覆盖：
    - `ArrowDown` / `ArrowUp` 移动 active option。
    - `Enter` reveal 当前 active option 并关闭 dropdown。
    - `Escape` 关闭 dropdown 且不冒泡给外层快捷键。
    - 鼠标 hover 同步 active option。
    - 搜索模式排序既有测试保持通过。

## 类型检查

- `npx tsc --noEmit`
  - 结果：通过。

## 生产构建

- `npm run build`
  - 结果：通过。
  - 备注：仍有仓库既有 lint warnings，本任务未新增阻断错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：通过，frontend 已重建并启动。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：`codescalpel-frontend` 状态为 Up，监听 `0.0.0.0:3000->3000/tcp`。
- `curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：`200`。

## 真实浏览器冒烟

使用 `frontend-verify` harness 打真实部署的 `http://192.168.67.3:3000`：

- 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 行为：
  - 按 `/`，验证搜索框获得焦点。
  - 输入 `Analyze`。
  - 验证 dropdown 打开且第一条默认 active。
  - 按 `ArrowDown`，验证第二条 `aria-selected=true`。
  - 按 `Escape`，验证 dropdown 关闭。
  - 再按 `ArrowDown` 打开 dropdown，按 `Enter` reveal active result。
  - 截图保存到 `/tmp/ua-cards-search-keyboard-navigation.png`。
- 结果：
  - `focusedByShortcut: true`
  - `listboxAfterEscape: false`
  - `afterEnter.listboxOpen: false`
  - `afterEnter.selectedCards: 1`
  - `CONSOLE_ERRORS: 0`
