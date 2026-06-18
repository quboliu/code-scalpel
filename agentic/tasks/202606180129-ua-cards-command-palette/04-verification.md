# 04 验证记录

## 静态与单测

- `git diff --check`：通过。
- `npm run test -- ua-cards-model geojson-api`：通过，2 个测试文件 / 2 个测试通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。构建仍输出仓库既有 React hook / a11y warning，本任务新增的 `CardsExportMenu` hook warning 已修掉。

## 部署

- `docker compose -f deployments/docker-compose.yml build frontend`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：HTTP 200。

## 真实浏览器验证

使用 `frontend-verify` Puppeteer harness 打真实 3000：

- Header 命令按钮可以打开命令面板。
- `Ctrl+K` 可以打开命令面板。
- `Esc` 可以关闭命令面板。
- 中文界面输入 `help` 可以匹配帮助命令。
- 帮助面板展示 `Cmd/Ctrl K` 与 `/` 快捷键说明。
- `Esc` 可以关闭帮助面板。
- 语言命令可以把 Cards locale 切到 `en`，命令面板显示 `Command Palette`。
- 主题命令可以切到浅色主题，`--ua-root` 为 `#f4f6f4`。
- 搜索命令执行后焦点停在 `ua-cards-search-input`。
- `view=map` 可加载。
- Console error 数：0。

截图：`/tmp/ua-cards-command-palette.png`。

## 验证中发现并修复的问题

- 中文界面输入英文 `help` 最初无法匹配帮助命令。根因是命令过滤索引没有包含 `action.id`，已加入 id 到搜索 haystack。
- 受控化 `CardsExportMenu` 后出现本轮新增 hook 依赖 warning，已改为 `updateOpen` 并补齐依赖。
- `Esc` 最初不能稳定关闭命令面板和帮助面板。根因是全局快捷键监听挂在 `window` 冒泡阶段，但真实事件只稳定到达 `document` 捕获阶段；已把 `useCardsKeyboardShortcuts` 改为 `document.addEventListener('keydown', ..., true)`，并在处理面板关闭时 `preventDefault/stopPropagation`。
- 搜索命令最初会因“先 focus 后关闭命令面板”丢失焦点。已改为命令面板先关闭，再下一帧执行命令 action。
