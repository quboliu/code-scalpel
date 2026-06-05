# commands —— 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore agent | 定位 /doc-collections 彩虹封面代码 | 找到 DocCard / coverGradient / ParadigmGalleryCard |
| 2 | curl :3000/doc-collections | 探活 | 200 |
| 3 | frontend-verify `node verify.cjs shot /doc-collections` | 改前 live 截图 | SHOT_SAVED，console error=0 |
| 4 | grep coverGradient（全 web/src） | 摸清引用点 | DocCard / ParadigmWorkspace / DiagramParadigmWorkspace / 单测 |
| 5 | Edit ×7 | 改 page.tsx + ParadigmWorkspace.tsx（去色条、图标内联、Pin 角标） | 成功 |
| 6 | `npx tsc --noEmit` | 类型检查 | exit 0 |
| 7 | `npx vitest run tag-color.test.ts` | 既有单测回归 | 17 passed |
| 8 | `npm run lint` | next lint | 仓库无 eslint 配置（交互式提示），跳过；以 next build 为编译门禁 |
| 9 | `docker compose build frontend` | 重建前端镜像（next build 门禁 + 部署） | 见 04 |
| 10 | `docker compose up -d frontend` | 重启前端容器 | 见 04 |
| 11 | frontend-verify 改后截图 ×2（文章/模板视图） | 症状级验收 | 见 04 |
