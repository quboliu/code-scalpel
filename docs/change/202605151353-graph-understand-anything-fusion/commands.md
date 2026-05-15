# 命令与工具记录

## 文档信息

- Task ID: 202605151353-graph-understand-anything-fusion
- 日期: 2026-05-15

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `ls 原型设计/Understand-Anything/` 等 | 盘点原型项目结构 | ✅ 找到 React + Vite + xyflow dashboard 包 |
| 2 | `find` / `cat README.md` / `cat CLAUDE.md`（原型）| 阅读原型设计语言与架构 | ✅ 确认 dark luxury + 13/5 节点色 + Info\|Files 侧栏 |
| 3 | `find web/app/src/app/(dashboard)/codesets/[id]/graph -type f` | 盘点我方图谱模块 | ✅ 16 个 _components + 4 个 _lib，5161 行 |
| 4 | `wc -l _components/* _lib/*` | 量化现状 | ✅ 见 02-current-state.md |
| 5 | `cat tailwind.config.js / globals.css` | 调研现有主题 token 体系 | ✅ HSL CSS vars + Tailwind v3 |
| 6 | `cat src/components/kg-graph/{GraphRenderer.tsx,index.ts}` | 摸清 G6 渲染器抽象层 | ✅ forwardRef + 完整 handle，扩展不破坏外部接口 |
| 7 | `date "+%Y%m%d%H%M"` | 取 task-id 时间戳 | ✅ 202605151353 |
| 8 | 写 01-requirements.md / 02-current-state.md / 03-design.md | 落盘三份分析与设计文档 | ✅ 1032 行 |
| 9 | `pnpm exec next build` | P1 改动后构建验证 | ✅ Compiled successfully，graph 路由 37.1 kB |
| 10 | `ss -tlnp` / `lsof -i :3000` / `docker ps` | 排查 3000 端口占用 | ✅ Docker 容器 codescalpel-frontend 占用 |
| 11 | `PORT=3010 pnpm exec next dev -p 3010` | 启动独立 dev server | ❌ 首次失败：MODULE_NOT_FOUND（pnpm 清空了共享 node_modules）|
| 12 | `rm node_modules && npm install --no-audit --no-fund --prefer-offline` | 在 feat 工作树内独立安装依赖 | ✅ 1169 packages，10s |
| 13 | `./node_modules/.bin/next dev -p 3010 &` | 用本地 next 启动 dev server | ✅ Ready in 1.8s |
| 14 | `curl http://localhost:8080/api/v1/auth/login` | 用 docker compose seed 账号登录（admin@codescalpel.local / Admin123456!）| ✅ 拿到 JWT |
| 15 | `curl /api/v1/projects` | 找到真实 codeset id（go-etcd-v3.5.16）| ✅ 94f6359c-66c6-4fcc-8ca5-5ca4a8f86580 |
| 16 | 新写 `scripts/graph-screenshot.mjs` | 用 Chromium headless + CDP 做症状级截图验证 | ✅ |
| 17 | `node scripts/graph-screenshot.mjs ... dark-luxury` | P1 黑金主题首次截图 | ⚠️ 局部生效（仅 wrapper 子树），顶部导航仍是亮色 |
| 18 | 调整 ThemePicker：`document.documentElement.setAttribute('data-theme', theme)` + cleanup | 把作用域提升到 html 根，离开路由 cleanup | ✅ |
| 19 | `node scripts/graph-screenshot.mjs ... dark-luxury`（v2）| 重新截图验证全屏黑金 | ✅ bodyBg=rgb(10,10,10)，整页深色 |
| 20 | `node scripts/graph-screenshot.mjs ... light` | 用 `?legacy=1` 回滚到亮色，确认 AC-9 | ✅ HuggingFace 亮色 + 紫色菱形节点完整呈现 |

## 已知副作用

- 步骤 11 中 pnpm 检测到没有 pnpm-lock.yaml 但有 package-lock.json，将共享 `code-scalpel/web/app/node_modules` 视为不一致并清空了。Docker 容器内的依赖在镜像层内，未受影响。已通过步骤 12 在 feat 工作树独立 `npm install` 恢复。后续阶段一律使用 `./node_modules/.bin/next` 直接调用，**避免再次使用 `pnpm exec`**。

## P2–P5 追加命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 21 | `next build`（P2） | TS 编译 + Tailwind 生成 + 路由 manifest | ❌ Map for-of 触发 `downlevelIteration` → 改 forEach 修复 |
| 22 | 重新 `next build`（P2）| 重试 | ✅ graph 路由 38.x kB |
| 23 | `curl /api/v1/projects/<id>/graph` + python3 解析 properties | 摸清后端 graph 节点字段（确认无 file_path）| ✅ 发现需要 qualified_name fallback |
| 24 | `node scripts/graph-screenshot.mjs ... files` | 截 Files Tab | ✅ qualified_name 派生树状路径完整呈现 |
| 25 | `next build`（P3）| 验证 CodeViewer / Help / 快捷键 | ❌ FileContentResponse.language 字段不存在 → 删除字段引用 |
| 26 | 重新 `next build`（P3）| 重试 | ✅ |
| 27 | `node scripts/graph-screenshot.mjs ... help` | 截 KeyboardShortcutsHelp Modal | ✅ kbd 键帽 + 衬线标题 + 三类分组 |
| 28 | `next build`（P4）| KGGraphRenderer 主题感知 | ✅ |
| 29 | `node scripts/graph-screenshot.mjs ... dark-luxury` 与 `... light` | 对照 P4 节点 spec | ✅ light 紫色菱形 vs dark 蓝色小点 |
| 30 | `next build`（P5）| H1 改 font-serif 后构建验证 | ✅ |
| 31 | `for spec in idle:.. files:.. help:..; do node scripts/graph-screenshot.mjs ...; done` | 终版三连屏 | ✅ |
| 32 | `cp /tmp/*.png docs/change/.../screenshots/` | 归档 10 张证据截图 | ✅ |
| 33 | `git log d7ed66e..HEAD --oneline` | 列阶段 commit | ✅ d7ed66e / d35b735 / fc730b0 / 0119838 + P5 待提交 |
