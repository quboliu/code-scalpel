# 命令与工具记录

## 文档信息

- Task ID: 202605140507-full-system-qa-sweep
- 日期: 2026-05-14

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `go build ./...` | 后端构建检查 | ✅ Exit 0 |
| 2 | `go test ./...` | 后端测试 | ✅ 9 包过，0 FAIL |
| 3 | `npx tsc --noEmit` | 前端类型检查 | ✅ Exit 0 |
| 4 | `npx vitest run` | 前端全量测试（扫描时） | ⚠️ 47/48 |
| 5 | `npm run build` | 前端生产构建 | ✅ Exit 0 |
| 6 | curl × 35 GET 端点（admin token） | 后端 API 冒烟 | ✅ 全 200 |
| 7 | `node /tmp/route-sweep.mjs`（CDP，自写） | 前端 27 路由 console/exception/4xx 扫描（首轮） | ⚠️ 全 500（.next 缓存损坏） |
| 8 | `rm -rf .next` | 删除损坏的 Next.js 增量缓存 | ✅ |
| 9 | 重启 `npm run dev -- --port 3010` | 干净重建 dev server | ✅ Ready |
| 10 | `node /tmp/route-sweep.mjs`（重跑） | 路由扫描（清缓存后） | ✅ 27/27 干净 |
| 11 | `node /tmp/graph-interact-probe.mjs`（CDP，自写） | 图谱模块交互探针 | ✅ 0 issue |
| 12 | Edit `_lib/types.ts` | 修 Bug-1 shortenLabel 截断长度 | ✅ |
| 13 | Edit `GraphRenderer.tsx` | 修 Bug-3 移除 zoom-debug 探针 | ✅ |
| 14 | `npx tsc --noEmit`（修复后） | 类型检查 | ✅ Exit 0 |
| 15 | `npx vitest run graph-types.test.ts` | 验证 shortenLabel 修复 | ✅ 23/23 |
| 16 | `npx vitest run`（修复后全量） | 全量回归 | ✅ 48/48 |
| 17 | `grep zoom-debug ...` | 确认探针无残留 | ✅ 无残留 |
| 18 | `node /tmp/graph-interact-probe.mjs`（清理后重跑） | 确认探针清理未破坏功能 | ✅ 0 issue |

## 工具说明

- CDP 脚本（`/tmp/route-sweep.mjs`、`/tmp/graph-interact-probe.mjs`、`/tmp/zoom-probe.mjs` 等）
  为本会话自写，基于 chromium `--remote-debugging-port` + 原生 WebSocket CDP 协议，
  无头驱动浏览器采集 console / exception / network / DOM 状态。参考 `scripts/studio-browser-smoke.mjs` 范式。
