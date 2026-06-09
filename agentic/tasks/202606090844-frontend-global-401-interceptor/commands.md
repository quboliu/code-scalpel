# commands.md
| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Read providers/useAuthStore/layout/api.ts | 复核 401 现状 + auth 流 | 确认无全局拦截、logout/ApiError.status 可用 |
| 2 | Write providers.tsx | 加 QueryCache/MutationCache onError + retry 函数 | 完成 |
| 3 | npx tsc --noEmit | 类型检查 | TSC_CLEAN |
| 4 | docker compose up -d --build frontend | 部署 | running, http 200 |
| 5 | frontend-verify puppeteer ×2 | live 症状级（回归 + 401 跳转）| 有效→/codesets 0err；无效→/login ✓ |
