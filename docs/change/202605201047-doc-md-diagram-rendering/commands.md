# 命令与工具记录

## 文档信息

- Task ID: 202605201047-doc-md-diagram-rendering
- 日期: 2026-05-20

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git branch --show-current && git worktree list` | 确认所在 worktree 与分支 | 通过，分支 `worktree-agent-ada25866cd1958aa6` |
| 2 | `ls draw/lib/engines/ 等` | 摸排 `/draw` 引擎实现 | 找到 mermaid/d2/plantuml/graphviz 适配器 |
| 3 | `grep -rl '/api/draw/render'` | 定位图渲染调用方 | 找到 route.ts、PreviewPanel 等 |
| 4 | `grep -rn 'render/d2\|render/plantuml' pkg/api` | 确认后端渲染端点 | router.go:816-817 已有 `/render/d2`、`/render/plantuml` |
| 5 | `cat web/app/package.json` | 查现有前端依赖 | mermaid / @viz-js/viz 等已在，markmap 缺失 |
| 6 | `npm config get registry && npm view markmap-lib version` | 确认 markmap 版本 | `markmap-lib`/`markmap-view` 均 0.18.12 |
| 7 | `npm pack markmap-lib markmap-view + tar` | 离线核对 markmap API | `Markmap.create`、`Transformer.transform` 签名确认 |
| 8 | `node -e "require('markmap-view').Markmap"` | 运行时校验 markmap 导出 | `function`，API 一致 |
| 9 | `npm install`（web/app） | 安装 markmap 依赖 | 通过，added 1279 packages |
| 10 | `npm run build`（web/app） | 全量类型检查 + 打包 | 通过，`✓ Compiled successfully`，29 页静态生成 |
| 11 | `npx eslint src/components/doc-collection/*.tsx` | 单独 lint 新文件 | 失败：standalone 找不到 eslint 配置；改由 `next build` 内置 ESLint 验证（已通过） |
| 12 | `git status --short && git diff --stat` | 核对改动范围 | 4 改 + 2 新增组件 + 1 新增 docs 目录 |
| 13 | `git add ... && git commit` | 提交本任务改动 | 见 05-delivery.md |
