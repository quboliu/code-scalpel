# 04 验证

## 构建 / 部署

- `bash ops/rebuild.sh frontend`：`docker compose build frontend` → `next build` **成功**
  （含 TS 类型检查，新组件 / 接线无类型错误）→ `up -d --no-deps --force-recreate frontend`，
  未碰 DB / 其他服务。容器 `codescalpel-frontend` 重新 Started。
- `curl http://192.168.67.3:3000/` → **HTTP 200**。

## DOM 核验

- `curl /` 抓 SSR HTML，grep 命中 ticker 内容行（`useState · useEffect · useMemo …` 多份重复），
  证明 42 行滚动层已正确 SSR 渲染、每行含两份等宽内容（无缝循环结构成立）。

## 症状级视觉验收（无头 Chromium 截图）

- `chromium --headless=new --screenshot` 抓 `http://192.168.67.3:3000/` 1440×900：
  - 整体：hero 主内容（标题 / 按钮 / 统计 / 预览卡）清晰，中心干净不被遮挡。
  - 放大左下角区域（`magick -crop 520x300 -resize 300%`）：清晰可见极淡蓝调代码多行，
    主题各异——`SELECT FROM`、`try catch throw finally panic recover error Result`、
    `public private static super class extends`、`lexer visitor symbol AST CFG DFG`、
    `MATCH RETURN MERGE DETACH RELATIONSHIP CYPHER`、`git commit cherry-pick HEAD` 等，
    在边缘隐约浮现、向中心渐隐。
- 滚动 / 反向视差为运行时 CSS 动画，静态截图无法体现，但 keyframes（`codeTickerLeft` /
  `codeTickerRight`）+ 每行 inline `animationName` / `animationDuration` 已正确接线；
  `prefers-reduced-motion` 下动画停。

## 结论

满足验收：hero 背后多行极淡滚动代码、主题各异、中心渐隐、主内容干净可点击；构建通过、线上落地。
