# 04 验证

## 自动化验证

- `npm ci --offline --ignore-scripts`：通过，安装 1449 packages，0 vulnerabilities。
- `npm run typecheck`：通过。
- `npm run test`：通过，119 test files / 609 tests。
- `npm run build`：通过。构建期间仍有既有 ESLint warnings（hooks/a11y/img），未阻断构建。
- `npm ci --offline --ignore-scripts --dry-run`：通过，确认手工更新后的 lockfile 可离线解析。

## 覆盖点

- `src/__tests__/app/draw-render-auth.test.ts`
  - 无凭证 POST `/api/draw/render` 返回 401 envelope。
  - 有会话但缺 CSRF 返回 403 envelope。
  - 会话 + CSRF 有效时才转发 PlantUML sidecar。
- `src/lib/studio/sanitizeSvg.test.ts`
  - `<script>` / 事件属性 / `javascript:` / 外链 href 被剥离。
  - SVG marker 引用与正文文本保留。
  - `sanitizeDrawioSvg` 兼容导出保留。

## 手工复核

- `rg -n "/api/draw/render"`：调用点仅 draw workbench 预览与 PlantUML 导出；已走方案 B。
- `rg -n "securityLevel: 'loose'" src`：无剩余 loose。
- `rg -n "dangerouslySetInnerHTML|sanitizeSvg"`：5 个 SVG 注入点均在设置 DOM 前调用 `sanitizeSvg`；CSS style 注入和既有 ImageViewer 安全处理不在本次 SVG 目标内。
- 死代码删除前逐项 grep，删除后再次 grep 无外部引用。
