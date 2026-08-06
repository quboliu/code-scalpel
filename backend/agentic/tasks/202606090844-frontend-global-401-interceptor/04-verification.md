# 04 验证

## 构建
- `npx tsc --noEmit` 通过（TSC_CLEAN）。
- docker compose up -d --build frontend：frontend running，/ http 200。

## Live 症状级验证（puppeteer，frontend-verify skill，真实部署）
脚本：goto /codesets → 量最终 URL + console error + 截图。CS_BASE_URL=localhost:3000。

| 场景 | 期望 | 实测 |
| --- | --- | --- |
| 有效 token（回归）| 留 /codesets、0 error | FINAL_PATH=/codesets，CONSOLE_ERRORS=0 ✓（截图：7 项目满渲染、Public0/Private7、筛选正常）|
| 无效/过期 token（401）| 跳 /login | FINAL_PATH=/login ✓（截图：Sign In 页）；1 console error = 预期的 401 网络响应（触发器本身，非 JS 错误）|

## 结论
401→logout→DashboardLayout 跳 /login 端到端打通；QueryCache/MutationCache + retry 改动对正常操作零回归。
