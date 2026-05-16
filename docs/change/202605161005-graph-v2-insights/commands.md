# 命令与工具记录

## 文档信息

- Task ID: 202605161005-graph-v2-insights
- 日期: 2026-05-16

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep -rn 'insights\|stats' web/app/src/lib/api` | 找 insights API | ✅ 找到 api.graph.insights |
| 2 | `grep -n 'GraphInsights\|hot_libraries' src/lib/api.ts` | 摸清 GraphInsights schema | ✅ |
| 3 | 读 _legacy/components/GraphStatsSidebar.tsx (inspiration only) | 看产品形态 | ✅ |
| 4 | 读 _v2/components/BookmarkPanel.tsx | 看 V2 抽屉范式 | ✅ |
| 5 | `./node_modules/.bin/next build` | TS 类型 / lint | ✅ ✓ Compiled successfully |
| 6 | `pkill + setsid next dev -p 3010` | 起 dev | ⚠️ 第一次起遇到 'Cannot find module ./vendor-chunks/next.js'；rm -rf .next 后正常 |
| 7 | `curl localhost:3010/codesets/.../graph` 预热 | 强制 dev compile | ✅ 6.5s 编完，二次 33ms |
| 8 | `node /tmp/insights-shot.mjs` 第一次 | chromium 跑测 | ❌ 白屏（dev 仍在挂死中） |
| 9 | `node /tmp/insights-shot.mjs` 第二次（重启后） | chromium 跑测 | ✅ Summary/Sections/Hot Functions 全部断言通过 |
| 10 | `git add ...` + commit + push | 提交 | 待执行 |

## 失败 / 反复点

- **dev server 启动失败**：之前会话 mix 了 `next build` 产物与 `next dev`，第一次 `next dev` 重启时报 `Cannot find module './vendor-chunks/next.js'` 然后进程退出。`rm -rf .next` + setsid 重启即修复。
- **`nohup ... &` 没真正后台化**：之前 `nohup ./node_modules/.bin/next dev ...` 在某些 shell 配置下进程仍跟随父 shell 退出，改用 `setsid` + `</dev/null` + `&` + `disown` 才稳定。
