# 命令与工具记录

## 文档信息

- Task ID: 202605212201-home-dashboard-visual-unification
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && date +%F` | 获取 task-id 时间戳与日期 | ✅ 输出 `202605212201` 与 `2026-05-21` |
| 2 | `git status --short --branch` | 检查工作区 | ✅ 当前分支 `feat/ui-upgrade`，工作区初始干净 |
| 3 | `sed -n ... page.tsx top-navbar.tsx immersive-mode.tsx` | 分析首页和 dashboard 当前背景/顶栏差异 | ✅ 找到首页 `#fbfbf8` 与 dashboard `bg-gray-50/50`、`bg-white` 差异 |
| 4 | `rg -n "bg-gray-50\|bg-white\|bg-\\[#fbfbf8\\]..."` | 搜索相关背景和字体类名 | ✅ 定位全局布局和顶栏差异 |
| 5 | `mkdir -p docs/change/202605212201-home-dashboard-visual-unification` | 创建任务目录 | ✅ 成功 |
| 6 | `apply_patch` | 创建需求、现状、方案和命令记录文档 | ✅ 写入成功 |
| 7 | `apply_patch` | 修改 `TopNavbar` 与 `ImmersiveLayout` 背景和顶栏样式 | ✅ 写入成功 |
| 8 | `npm run build` | 生产构建验证 | ✅ 通过 |
| 9 | `pkill -f "next dev -H 0.0.0.0 -p 3002" || true` | 停止旧 3002 dev server | ✅ 执行完成 |
| 10 | `rm -rf .next && npm run dev -- -H 0.0.0.0 -p 3002` | 清缓存并重启 3002 | ✅ 启动成功 |
| 11 | Puppeteer 访问首页、登录后 `/codesets` 英文模式、`/codesets` 中文模式 | 截图并读取 computed style | ✅ 生成截图和 `visual-unification-verification.json` |
| 12 | `view_image codesets-zh-unified-3002.png` | 人工查看中文模式顶栏 | ✅ 中文菜单可读，无明显溢出 |
| 13 | `curl -I --max-time 5 http://127.0.0.1:3002/ && curl -I --max-time 5 http://127.0.0.1:3002/codesets` | 确认 3002 路由存活 | ✅ 两个路由均返回 200 |

