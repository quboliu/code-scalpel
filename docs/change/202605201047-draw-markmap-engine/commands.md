# 命令与工具记录

## 文档信息

- Task ID: 202605201047-draw-markmap-engine
- 日期: 2026-05-20

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree list` / `git branch --show-current` | 确认隔离 worktree 与分支 | ✅ 分支 worktree-agent-aef96f72a320ef12f |
| 2 | `find draw -type f` / `ls draw/lib` | 摸清 draw 模块文件结构 | ✅ 定位引擎适配器目录 |
| 3 | `grep -rn "plantuml\|d2\|graphviz" --include="*.go"` | 找后端引擎枚举硬编码点 | ✅ 找到 dto.go / prompts.go / tagger.go / style_features.go |
| 4 | `grep -rln "renderServer\|/api/draw/render"` | 找渲染调用链消费方 | ✅ 定位 PreviewPanel / render route |
| 5 | `npm view markmap-lib/markmap-view/markmap-common version` | 查 markmap 包版本与 peer deps | ✅ lib/view 0.18.12，common 0.18.9 |
| 6 | `npm pack markmap-view markmap-lib && tar -xzf` | 离线解包检查 markmap API 与 exports map | ✅ 确认 Markmap.create / Transformer / no-plugins 子路径 |
| 7 | `node --version` / `npm --version` | 确认运行环境 | ✅ node v22.22.0 / npm 11.8.0 |
| 8 | `grep next.config.js` | 查 transpilePackages / alias 现状 | ✅ 现状记录 |
| 9 | `mkdir -p docs/change/202605201047-draw-markmap-engine` | 建任务目录 | ✅ |
| 10 | `npm install markmap-lib@^0.18.12 markmap-view@^0.18.12 markmap-common@^0.18.12` | 首次装 markmap 依赖 | ❌ 失败：markmap-common 无 0.18.12 版本（ETARGET）|
| 11 | `npm view markmap-common versions` | 查 markmap-common 实际最新版 | ✅ 最新 0.18.9 |
| 12 | `npm install markmap-lib@^0.18.12 markmap-view@^0.18.12 markmap-common@^0.18.9` | 用正确版本重装 | ✅ 成功 |
| 13 | `npm ls markmap-lib markmap-view markmap-common` | 确认依赖树 | ✅ lib 0.18.12 / view 0.18.12 / common 0.18.9 |
| 14 | `go build ./...` | 后端编译检查 | ✅ 通过 |
| 15 | `go vet ./...` | 后端静态检查 | ✅ 通过 |
| 16 | `go test ./pkg/diagramsets/...` | diagramsets 单测（含新增 markmap case）| ✅ 通过 |
| 17 | `go test ./pkg/agent/tools/drawtools/...` | drawtools 单测 | ✅ 通过 |
| 18 | `npm run build` | 前端 next build 全量类型检查（首次）| ❌ 失败：ENGINE_TINT/ENGINE_CHIP 缺 markmap 键 |
| 19 | `npm run build` | 补齐三处 Record 后重新构建 | ✅ `✓ Compiled successfully` |
| 20 | `node -e "import('markmap-lib/no-plugins')..."` | 模块解析 + transform 冒烟 | ✅ transform 产出正确树，Markmap.create 存在 |
| 21 | `git diff --stat` / `git status --short` | 确认改动范围干净、无无关脏文件 | ✅ 仅本任务文件 |
| 22 | `git add` / `git commit` | 提交本任务改动 | ✅ 见 05-delivery.md |
