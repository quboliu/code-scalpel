# 03 方案设计

## 最终方案

- `CardsBreadcrumb` 根据 `activeLayer` / `activePackage` 判断是否 drill-in。
- overview：
  - 当前项目概览作为普通文本显示。
  - 不显示 Esc 提示。
- drill-in：
  - `项目概览` 保持按钮，可回 overview。
  - package 层时，layer 也保持按钮，可回 layer overview。
  - 当前层级显示为文本。
  - 末尾显示 `(${locale.common.escBackHint})`。
- 增加：
  - `data-testid="ua-cards-breadcrumb"`
  - `data-testid="ua-cards-breadcrumb-esc-hint"`
- CSS 增加 active/current/hint 样式，沿用现有 UA palette。

## 验证方案

- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend 重建并部署到 `3000`
- 真实浏览器：
  - overview breadcrumb 无 Esc hint。
  - 点击 layer 后有 Esc hint。
  - 按 Escape 后回 overview 且 Esc hint 消失。
  - Console errors 为 `0`。
