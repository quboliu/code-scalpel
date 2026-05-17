# 05 交付总结与闭环 · 全系统 QA 扫描

## 文档信息

- Task ID: 202605140507-full-system-qa-sweep
- 任务分级: A 级
- 日期: 2026-05-14
- 状态: **已闭环**

## A. 变更说明

### A.1 改了什么
对 code-scalpel 做了一次系统性体检（后端 build/test、前端 tsc/build/test、35 个 API 端点冒烟、
27 个前端路由 CDP 扫描、图谱模块交互探针），发现 3 个问题，修复其中 2 个代码类问题、
处理 1 个操作类问题。

### A.2 改动文件
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts` —— `shortenLabel` 截断长度修正（Bug-1）
- `web/app/src/components/kg-graph/GraphRenderer.tsx` —— 移除 zoom-debug 临时探针约 50 行（Bug-3）
- `.next/` —— 删除重建（Bug-2，非版本控制内容）
- `docs/change/202605140507-full-system-qa-sweep/` —— 01-05 + commands

### A.3 配置 / 接口 / 数据变更
- 无。三处改动均为前端代码 / dev 缓存 / 文档。

### A.4 回滚预案
- `git revert` 本次 commit 即可，无 DB / 接口 / 配置牵连。

### A.5 已知限制
- 本次为"自动化客观扫描 + 明确 bug 修复"，未做穷尽式手工逐功能验证（系统 20+ 模块）。
- API 冒烟只覆盖 GET 端点；POST/PATCH/DELETE 的写路径未在本轮系统性覆盖（M4 bookmark 的写路径
  此前已单独 curl 验证过）。
- `.next` 缓存损坏是 dev-only 操作问题，已处理但无法从代码层根除（属 Next.js dev server 特性）。

## B. 闭环验收

### B.1 需求完成度

| AC | 描述 | 状态 |
| --- | --- | --- |
| AC-1 | 后端构建测试 | ✅ go build + go test 全过 |
| AC-2 | 前端构建测试 | ✅ tsc + build + vitest **48/48**（修复后） |
| AC-3 | API 冒烟 | ✅ 35 个 GET 端点全 200 |
| AC-4 | 前端路由扫描 | ✅ 27/27 路由干净（清 .next 后） |
| AC-5 | 发现的 bug 修复 | ✅ Bug-1 修复、Bug-3 清理、Bug-2 处理 |
| AC-6 | 文档闭环 | ✅ 01-05 + commands 齐全 |

### B.2 验证证据
- `go build` / `go test` Exit 0；`tsc` Exit 0；`npm run build` Exit 0。
- `vitest run` 修复前 47/48 → 修复后 **48/48**。
- CDP 路由扫描（清 .next 后）27/27 干净；CDP 图谱交互探针修复前后均 0 issue。

### B.3 遗留问题
- 无阻塞性遗留。
- 系统其余模块（advisor / generation / artifact / extraction / template 等）本轮只做了
  API GET 冒烟 + 路由加载扫描，未做深度功能验证 —— 如需更深可另立专项 task。
- `errors/` 目录与 `web/app/node_modules` 软链为未跟踪项，是调试产物 / 本地软链，不入库（符合预期）。

### B.4 上线建议
- 本次改动低风险、已验证，可随 feat/graph-enhance 分支一起发布。
- 整体系统健康度：后端、前端构建测试、API、前端路由全部通过 —— 系统处于可用状态。

### B.5 后续待办
| 优先级 | 项 |
| --- | --- |
| P2 | 写路径（POST/PATCH/DELETE）的系统性 API 测试 |
| P3 | 非图谱模块（advisor/generation/artifact 等）深度功能验证专项 |

### B.6 闭环签字
- 代理：扫描完成、2 个代码 bug 修复 + 1 个操作问题处理、48/48 测试通过、文档齐全。
