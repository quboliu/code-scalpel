# 04 部署与验证 · 全系统 QA 扫描

## 文档信息

- Task ID: 202605140507-full-system-qa-sweep
- 日期: 2026-05-14

## 1. 扫描阶段验证（现状采集）

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 后端构建 | `go build ./...` | ✅ Exit 0 |
| 后端测试 | `go test ./...` | ✅ 9 包过，0 FAIL |
| 前端类型 | `npx tsc --noEmit` | ✅ Exit 0 |
| 前端构建 | `npm run build` | ✅ Exit 0 |
| 前端测试（扫描时） | `npx vitest run` | 47/48（shortenLabel 失败） |
| API 冒烟 | curl 35 GET 端点 | ✅ 全 200 |
| 路由扫描（清缓存后） | CDP 27 路由 | ✅ 27/27 干净 |
| 图谱交互探针 | CDP 点击各面板/控件 | ✅ 0 issue |

## 2. 修复后验证

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 前端类型（修复后） | `npx tsc --noEmit` | ✅ Exit 0 |
| shortenLabel 单测 | `npx vitest run graph-types.test.ts` | ✅ 23/23 |
| 前端全量测试（修复后） | `npx vitest run` | ✅ **48/48**（之前 47/48） |
| zoom-debug 残留检查 | `grep zoom-debug GraphRenderer.tsx page.tsx` | ✅ 无残留 |
| 图谱交互探针（清理后） | CDP 重跑 graph-interact-probe | ✅ 0 issue（缩放/切档/书签/时间轴/右键全正常） |

## 3. 症状级验证说明

- 自动化层面（build/test/API/路由/交互探针）已用 CDP 取得症状级证据。
- Bug-1 修复：单测从 fail → pass，是直接的症状级证据。
- Bug-3 清理：CDP 交互探针 0 issue，确认移除探针未破坏缩放控件 / 各面板功能。
- Bug-2：非代码问题，处理动作（清 .next 重启）已执行，重跑扫描 27/27 干净即为证据。

## 4. 部署

- 后端：本次无后端改动，docker server 不需重新部署。
- 前端：dev server（3010）已在 `.next` 清理后干净重启；Fast Refresh 会加载本次两处前端改动。
  生产部署时 `npm run build` 已验证可正常产出。

## 5. 运维提示（沉淀）

- dev server 出现 `Error: Cannot find module './vendor-chunks/*.js'` →
  `.next` 增量缓存损坏，停 dev server → `rm -rf .next` → 重启即可。常见于长会话内高频代码改动。
