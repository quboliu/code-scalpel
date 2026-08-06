# 验证说明

## 本 agent 可执行的验证

- 只读 puppeteer 对 live `http://192.168.67.3:3000` 量到现状差异（见 02-current-state 表格），确认根因在 dashboard `<main>` 的路由分支，而非 DocWorkbenchShell 内部高度类。
- 静态核对：doc-workbench 目录已无 `100vh` / `h-[calc` / `3.5rem` 残留（grep 空），消除视口硬编码假设。

## 无法在本 agent 执行的验证

- 本机 web/app 无 node_modules，无法 `tsc` / `next build`；改动未部署。
- fix 后的症状级验证（doc 与 draw MyBucket box 对齐、切换无跳位、doc 功能不退化）需主 agent 构建部署后用 puppeteer 复测：
  - 期望：doc 下 MyBucket x≈8、高度≈draw（与 draw 同一 immersive main），无横向溢出。
  - 期望：doc ↔ draw 切换 MyBucket bounding box 一致。

## 命令

见 commands.md。
