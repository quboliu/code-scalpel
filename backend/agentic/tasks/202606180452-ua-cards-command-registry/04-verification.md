# 04 验证记录

## 静态检查

- `git diff --check`：通过，无空白错误。

## 自动化测试

- `cd web/app && npm run test -- ua-cards-command-registry ua-cards-shortcut-registry ua-cards-dashboard-shell`：通过，3 个测试文件、10 个测试通过。

覆盖点：

- 命令 action 顺序保持不变。
- Search/Help shortcut 仍来自 `cardsShortcutRegistry`。
- group 本地化、theme active 状态正确。
- Search、Filter、Path、Export、Fit、Overview、Help、Language、Theme 回调可执行。

## 构建

- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。
- `docker compose -f deployments/docker-compose.yml build frontend`：通过；仍有既有 Node engine / npm audit / React hook lint warning，非本切片新增阻塞。

## 部署

- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `HTTP/1.1 200 OK`。

## 症状级验证

使用 `frontend-verify` 在真实 3000 页面验证：

- `Ctrl + K` 可打开命令面板。
- 命令面板包含 11 个既有 action，顺序为 `search/filter/path/export/fit-view/overview/help/language/theme-dark/theme-light/theme-contrast`。
- Search action 可聚焦 `ua-cards-search-input`。
- Help action 可打开 `ua-cards-help-overlay`。
- Theme Light action 可把 shell `data-theme` 改为 `light`。
- Language action 可把界面切换到英文文案。
- Console errors：0。
- 截图：`/tmp/ua-cards-command-registry.png`。

验证中间发现一次脚本选择器误判：`[data-testid^="ua-cards-command-"]` 会把 header button、palette 和 input 也算进去；已改为按预期 action id 精确检查。
