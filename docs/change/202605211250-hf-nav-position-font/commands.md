# 命令与工具记录

## 文档信息

- Task ID: 202605211250-hf-nav-position-font
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && date +%F` | 获取 task-id 时间戳与日期 | ✅ 输出 `202605211250` 与 `2026-05-21` |
| 2 | `git status --short --branch` | 检查当前分支和工作区 | ✅ 当前分支 `feat/ui-upgrade`，工作区干净 |
| 3 | `sed -n ... top-navbar.tsx` | 查看 dashboard 顶栏当前实现 | ✅ 确认品牌 18px/600，菜单 500/600 |
| 4 | `sed -n ... page.tsx` | 查看首页公开顶栏当前实现 | ✅ 确认品牌和菜单仍为加粗版本 |
| 5 | `web.open https://huggingface.co/spaces` / `web.open https://huggingface.co/` | 查看 Hugging Face 页面结构 | ✅ 成功 |
| 6 | `mkdir -p docs/change/202605211250-hf-nav-position-font/{screenshots,research}` | 创建任务目录 | ✅ 成功 |
| 7 | Chromium + Puppeteer 脚本访问 Hugging Face 首页和 Spaces | 截图并提取顶栏布局与字体 computed style | ✅ 生成 `hf-nav-position-font.json` 和截图 |
| 8 | `apply_patch` | 创建需求、现状、方案和命令记录文档 | ✅ 写入成功 |
| 9 | `apply_patch` | 修改 dashboard 顶栏和首页公开顶栏字体与菜单位置 | ✅ 写入成功 |
| 10 | `npm run build` | 生产构建验证 | ✅ 通过 |
| 11 | `pgrep -af "next dev\|npm run dev"` / `lsof -iTCP:3002` | 检查 3002 旧进程 | ✅ 找到旧 dev server |
| 12 | `pkill -f "next dev -H 0.0.0.0 -p 3002" || true` | 停止旧 3002 dev server | ✅ 执行完成 |
| 13 | `rm -rf .next && npm run dev -- -H 0.0.0.0 -p 3002` | 清缓存并重新启动 3002 | ✅ 启动成功 |
| 14 | Chromium + Puppeteer 访问首页、登录并访问 `/codesets` | 最终截图、前后端联通和 computed style 验证 | ✅ 生成 `local-nav-position-font-verification.json` |
| 15 | `view_image local-codesets-nav-hf-font-3002.png` | 人工查看 dashboard 顶栏截图 | ✅ 菜单组已右移，字体回到 400 |
| 16 | `curl -I --max-time 5 http://127.0.0.1:3002/ && curl -I --max-time 5 http://127.0.0.1:3002/codesets` | 确认 3002 路由存活 | ✅ 两个路由均返回 200 |

