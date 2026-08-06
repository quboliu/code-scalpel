# 04 验证记录

## 静态与单元验证

- `git diff --check`：通过。
- `npm run test -- ua-cards-shortcut-registry`：通过，`1` 个测试文件、`5` 个测试用例全部通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。构建过程中出现仓库既有 React hook / img lint warning，本次快捷键改动无新增阻断错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml build frontend`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过。
- `curl .../graph?view=cards`：返回 `200`。

## 症状级浏览器验证

使用 `frontend-verify` 对真实部署的 `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` 做 Chromium 键盘冒烟：

- `Shift + /` 触发帮助面板，兼容 `?` 快捷键。
- `Escape` 关闭帮助面板。
- `f` 打开 filter panel。
- `Escape` 关闭 filter panel。
- `p` 打开 path finder。
- `Escape` 关闭 path finder。
- `e` 打开 export menu。
- `Escape` 关闭 export menu。
- `d` 触发 diff 快捷键无 console error；当前项目没有 diff 数据，因此按钮仍显示 `差异OFF`，不显示 legend。
- 点击 layer 进入下层后，`Escape` 返回项目概览，节点数从 `22` 回到 `8`。
- Console errors：`0`。
- 截图：`/tmp/ua-cards-keyboard-shortcuts.png`。

## 修正记录

首次浏览器验证发现 `Shift + ?` 未打开帮助。根因是 Puppeteer 中 `Shift + /` 生成 `event.key="/"` 且 `shiftKey=true`，而 `page.keyboard.press('?')` 生成 `event.key="?"` 且 `shiftKey=false`。最终实现同时兼容已解析的 `?` 和物理 `Shift + /`，避免键盘布局差异导致快捷键失效。
