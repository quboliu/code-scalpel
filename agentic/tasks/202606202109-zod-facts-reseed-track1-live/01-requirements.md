# 01 需求分析：zod facts 重生成（Track 1 live）调查 + 工具

> 任务：202606202109-zod-facts-reseed-track1-live

## 背景

zod（TS 项目）的代码 facts 是 2026-05-28 旧 worker-ts 一次性 job 的冻结输出：345 个文件全归
单一扁平 package `source`，且混入 TS 编译器自带 `node_modules/typescript/lib` 的 lib.*.d.ts。
Track 1 修复（新 worker-ts：按目录派包 + 排除 node_modules/编译器 lib）已由红绿真 worker 测
证明，但没在 zod 上 live 体现——zod facts 冻结、server 重启不重跑 worker。

## 目标

1. **调查**：zod facts 的 seed 机制（带 file:line）、重生成路径、验证检查。
2. **产出**：一份具体、安全、turnkey 的重生成程序 + 一个可运行脚本，用新 worker-ts 重生成
   zod facts 并验证 Track 1 live。

## 非目标

- 不在 live 上执行重生成（HOST review 后亲自做）。
- 不修 DTO oneof / 不动 worker-ts 代码（Track 1 已实现并部署）。
- 不做彻底物理清理旧 `:Deleted` 节点（非必需）。

## 用户故事

作为维护者（HOST），我要一个"按一个按钮"就能安全重生成 zod facts 的脚本：默认只读体检不动库，
确认后才写、自动等待、自动 fail-closed 验证 Track 1（多包 + 零泄漏），让我放心在主栈上跑。

## 输入 / 输出

- 输入：运行中的主栈（server:8080 / worker-ts / postgres / neo4j）、`example/zod-3.25.76.zip`（已上传 S3）。
- 输出：`reseed-zod-track1.sh` + 02/03/04/05 文档 + commands.md。

## 影响范围

- 工具运行时：仅新增 1 行 `jobs`（pending typescript）+ 覆盖 zod 这一个 project 的 Neo4j 投影。
- 本任务产出物：只在任务目录 + 一个脚本文件；不碰生产代码。

## 约束

- 硬安全：绝不 mutate 主 Neo4j、绝不 compose up/recreate、绝不 live 执行重生成；只读 curl 调查可。
- 凭证只走 shell/env，绝不 echo / 落盘明文。证据级（seed 机制 file:line）。不派嵌套 subagent。不写 skills/。不 git commit。

## 风险

- API 触发被 DTO oneof 挡死（typescript 不在白名单）→ 改走直插 job（已设计）。
- 增量写只标 `:Deleted` 不物理删 → 验证须走"活视图"读路径（已设计）。

## 验收

- 调查结论可落地（seed 机制、重生成程序、验证检查清楚）。
- 脚本 dry-run 只读可跑通，正确呈现 BEFORE 坏状态、前置体检、SQL 与 commit_hash 复用。
- 文档写明 live 执行由 HOST 跑 `CONFIRM_RESEED=1`。
