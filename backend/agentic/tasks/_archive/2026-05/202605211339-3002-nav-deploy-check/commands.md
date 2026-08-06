# 命令与工具记录

## 文档信息

- Task ID: 202605211339-3002-nav-deploy-check
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `readlink -f /proc/401848/cwd` / `ps -p ...` | 查看 3002 进程工作目录和启动时间 | ✅ 工作目录为当前 `web/app` |
| 2 | `rg -n "ml-5\|text-base font-normal..." web/app/src/...` | 确认源码包含右移和字体设置 | ✅ 找到 `TopNavbar` 的 `ml-5` 和 `font-normal` |
| 3 | `git log --oneline -5 && git status --short --branch` | 检查当前提交和工作区 | ✅ 当前分支 `feat/ui-upgrade`，工作区干净 |
| 4 | `ss -ltnp | rg ':3002\|State'` | 检查 3002 监听 | ✅ `0.0.0.0:3002` 正在监听 |
| 5 | Puppeteer 访问 `/codesets` 并读取 `header nav` computed style | 验证重启前 3002 是否已包含右移设置 | ✅ class 为 `ml-5`，margin-left 为 20px |
| 6 | `pkill -f "next dev -H 0.0.0.0 -p 3002" || true` | 停止旧 3002 dev server | ✅ 执行完成 |
| 7 | `rm -rf .next && npm run dev -- -H 0.0.0.0 -p 3002` | 清缓存并重新启动 3002 | ✅ 启动成功 |
| 8 | Puppeteer 登录并访问 `/codesets` | 验证重启后页面状态 | ✅ 页面进入 `/codesets` 并显示完整顶栏 |
| 9 | Puppeteer 读取 `header nav`、第一个菜单和品牌 computed style | 验证重启后右移与字体设置 | ✅ `header nav` 为 `ml-5`，margin-left 20px，字体 16px / 24px / 400 |

