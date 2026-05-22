# 命令与工具记录

## 文档信息

- Task ID: 202605212242-dashboard-nav-font-tune
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && date +%F` | 获取 task-id 时间戳与日期 | ✅ 输出 `202605212242` 与 `2026-05-21` |
| 2 | `git status --short --branch` | 检查工作区 | ✅ 当前分支 `feat/ui-upgrade`，工作区初始干净 |
| 3 | `sed -n '1,140p' web/app/src/components/layout/top-navbar.tsx` | 查看工作台顶部菜单实现 | ✅ 定位到 `TopNavbar` 桌面菜单字体类 |
| 4 | `sed -n '40,75p' web/app/src/app/page.tsx` | 查看首页导航实现 | ✅ 确认首页导航独立实现，本次不修改 |
| 5 | `sed -n '140,240p' web/app/src/components/layout/top-navbar.tsx` | 查看移动菜单实现 | ✅ 定位到移动菜单字体类 |
| 6 | `mkdir -p docs/change/202605212242-dashboard-nav-font-tune` | 创建任务目录 | ✅ 成功 |
| 7 | `apply_patch` | 创建需求、交付和命令记录文档 | ✅ 写入成功 |
| 8 | `apply_patch` | 调整工作台桌面与移动导航字体类 | ✅ 从 `text-base font-semibold` 改为 `text-[15px] font-medium` |
| 9 | `npm run build` | 构建检查 | ✅ 通过 |
| 10 | `pgrep/kill/ss` | 停止旧 3002 并确认端口释放 | ✅ 成功 |
| 11 | `rm -rf .next && npm run dev -- -H 0.0.0.0 -p 3002` | 重启 3002 服务 | ✅ 启动成功，`Ready in 1628ms` |
| 12 | `curl -sS -I http://192.168.67.3:3002/ ...` | 验证首页与 `/codesets` 可访问 | ✅ 均返回 HTTP 200 |
| 13 | `rg -n "text-\\[15px\\] font-medium\|text-base font-semibold" ...` | 检查工作台与首页字体类边界 | ✅ 工作台为 `15px/medium`，首页保留 `base/semibold` |
| 14 | `chromium --headless=new --remote-debugging-port=9224 ...` | 登录后验证 `/codesets` 工作台菜单计算样式 | ✅ 菜单均为 `15px / 500` |
| 15 | `chromium --headless=new --remote-debugging-port=9225 ...` | 验证首页菜单计算样式未变 | ✅ 首页菜单仍为 `16px / 600` |
| 16 | `git diff --check` | 检查空白错误 | ✅ 通过 |
| 17 | `git status --short --branch` | 检查待提交范围 | ✅ 仅包含本任务文件 |
| 18 | `git diff --stat` | 查看代码改动规模 | ✅ 代码仅 1 个文件 2 行变更 |
| 19 | `git add ...` | 暂存本任务代码与文档 | ✅ 成功 |
| 20 | `git commit -m "fix(ui): soften dashboard navigation labels" -m "task: 202605212242-dashboard-nav-font-tune"` | 提交本任务 | ✅ 成功 |
| 21 | `git push origin feat/ui-upgrade` | 推送当前分支 | ✅ 成功 |
