# 验证记录

## 静态检查

- `npm run lint`：通过。存在仓库既有 React Hook / a11y / img warning，未阻断。
- `npx tsc --noEmit`：通过。
- `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`：通过，1 个测试文件 13 个用例通过。

## 构建

- `npm run build`：通过。Next.js production build 完成。
- 发现 HelpOverlay 中 `ArrowRight` / `Ctrl + K` 等长 keycap 在固定列宽下视觉拥挤后，补充 CSS 自适应宽度修正，并再次执行 `npm run build`：通过。

## 部署

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`：通过，`codescalpel-frontend` 已使用最新镜像启动。
- `docker compose -f deployments/docker-compose.yml ps frontend`：frontend 运行中，端口 `0.0.0.0:3000->3000/tcp`。
- `curl http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `200`。

## 症状级验证

使用 `frontend-verify` 在真实 3000 页面打开 Cards 视图，按 `?` 触发 HelpOverlay：

- `通用` / `导航` / `导览` / `视图` 四个分组标题均存在。
- 关闭提示 `按 Esc 或点击背景可关闭本帮助面板。` 存在。
- 快捷键 keycap 数量为 10。
- keycap 溢出列表为空，`ArrowRight`、`Ctrl + K` 等长文本没有被压缩或换行。
- `CONSOLE_ERRORS: 0`。
- 截图：`/tmp/ua-cards-help-shortcut-groups.png`。
