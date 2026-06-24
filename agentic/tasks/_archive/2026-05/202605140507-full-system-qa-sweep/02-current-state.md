# 02 现状分析 · 扫描结果与 bug 清单

## 文档信息

- Task ID: 202605140507-full-system-qa-sweep
- 日期: 2026-05-14

## 1. 扫描执行情况

| 检查项 | 工具/命令 | 结果 |
| --- | --- | --- |
| 后端构建 | `go build ./...` | ✅ Exit 0 |
| 后端测试 | `go test ./...` | ✅ 9 个有测试的包全过，0 FAIL |
| 前端类型 | `npx tsc --noEmit` | ✅ Exit 0 |
| 前端构建 | `npm run build` | ✅ Exit 0（生产构建，所有路由产出） |
| 前端测试 | `npx vitest run` | ⚠️ 47/48（`shortenLabel` 失败 → Bug-1） |
| 后端 API 冒烟 | curl 35 个 GET 端点（admin token，gin 项目） | ✅ 全部 200 |
| 前端全路由扫描 | CDP 遍历 27 路由抓 console error / exception / 4xx+ | ⚠️ 首轮全 500（→ Bug-2），清 .next 重跑后 27/27 干净 |
| 图谱模块交互探针 | CDP 点击缩放控件 / 切档 / 书签 / 时间轴 / 右键菜单 | ✅ 0 issue |

## 2. Bug 清单

### Bug-1（已修）：`shortenLabel` 单测失败

- 位置：`web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts` `shortenLabel`
- 症状：`graph-types.test.ts` 的 `truncates long plain name` 期望截断输出长度 = 20，实际 = 25。
- 根因：纯名分支 `${label.slice(0, 22)}...` = 22 + 3 = 25 字符；与测试约定的 20 不一致。
  点分名分支 `slice(0, 20)` 上限 23，也不严格 ≤ 20（测试碰巧用了短末段才通过）。
- 严重度：低（仅图谱节点标签显示用），但破坏测试套件 green。

### Bug-2（已修，操作类）：dev server `.next` 缓存损坏

- 症状：CDP 路由扫描首轮，从 `?city_map=1` 起所有路由 500：
  `Error: Cannot find module './vendor-chunks/@radix-ui.js'`（`.next/server/webpack-runtime.js`）。
- 根因：本会话对 `GraphRenderer.tsx` 反复编辑十余次，Fast Refresh 频繁触发，dev server 的 `.next`
  增量构建缓存进入不一致状态。**非源码 bug** —— `npm run build` 生产构建干净通过证明源码无问题。
- 严重度：中（开发体验），但只影响 dev server，不影响生产构建。
- 处理：`rm -rf .next` + 重启 dev server → 重跑路由扫描 27/27 干净。
  运维提示：dev 期间若出现 `Cannot find module ... vendor-chunks`，删 `.next` 重启即可。

### Bug-3（已修，技术债）：GraphRenderer 残留 zoom-debug 探针

- 位置：`web/app/src/components/kg-graph/GraphRenderer.tsx`
- 症状：前序排查 Mac 触控板缩放问题时加的 `[zoom-debug]` 临时探针未清理 —— graph created /
  DOM wheel 监听 / G6 wheel / aftertransform / renderData 前后 zoom / zoomTo called / BAD COORDS
  等约 10 处 console 输出，污染控制台。
- 严重度：低（技术债 / 控制台噪音）。
- 处理：移除全部探针，保留功能性逻辑（aftertransform→emitViewport、首屏 fitView、
  renderData 失败的 error 日志）。

## 3. 未发现问题的区域（确认健康）

- 后端：所有 Go 包编译通过、有测试的包测试通过、35 个 API 端点全部正常响应。
- 前端：27 个路由（codesets 各子页、graph-db 各子页、tasks 各子页、doc-collections、
  graph-templates、draw）全部加载无 console error / 未捕获异常。
- 图谱模块：缩放控件、三档切换、书签面板、时间轴面板、右键菜单交互全部无异常。
- 前序改造（M1-M7 图谱增强 + 空间恒常性）：无回归。

## 4. 与本次需求的耦合

本次只动两处前端代码（types.ts 的 shortenLabel、GraphRenderer.tsx 的探针清理），
均低风险、范围清晰，不涉及后端 / DB / 接口。
