# 05 - 交付总结（Follow-ups + Merge to main）

- Task ID：202605241104-space-storage-followups
- 日期：2026-05-24
- 任务级别：A 级
- 分支：feat/space-storage-industrial → main

## 一、变更说明

### 改了什么

4 项 follow-up 全部落地：

| FU | 内容 |
|---|---|
| FU1 | Service 层 Redis cache wire（GetTree singleflight + GetContent immutable cache + 写后 DEL）|
| FU2 | server /health docker-compose healthcheck（hocuspocus depends_on 不再 flap）|
| FU3 | 前端 Plate editor + Yjs / Hocuspocus（lazy require，默认 toggle OFF）|
| FU4 | 1M items COPY seeder 脚本（不跑） |

总：2 个 commit（FU1+FU2+FU4 = `e247926`；FU3+收口 = 本 commit）。

### 为什么这么改

用户决断：「先不做实测，先把 follow-up 做完，全部合并到主分支之后，我们再来做实测」。所有 follow-up 落地后 merge main，实测在后续。

### 三方协作

| 方 | 角色 |
|---|---|
| claude | FU1/FU2/FU4 实施 + 集成 + 总收口 + merge main |
| codex gpt-5.5 | FU3 前端 Yjs binding（hook + toggle + 编辑器接入） |

### 接口 / 数据 / 配置变更

- 新增前端 deps：yjs / y-protocols / @hocuspocus/provider
- 新增前端 hook：use-space-collab.ts
- docker-compose server service：加 healthcheck
- 后端：cache 注入贯穿 router → service；增 invalidateProjectTreeCache 钩子

### 回滚预案

`git revert` 任一 commit；cache / 协作 / healthcheck 均有 fallback。

### 已知限制

- FU3 require @hocuspocus/provider 在 runtime 若 node_modules 没拉就 crash —— 但 toggle 默认 OFF，安全
- 1M seeder + k6 实测未跑（用户授权后）
- Sentinel 客户端 / PgBouncer 切流 / shadow read 仍是 v2

## 二、闭环验收

| AC | 项 | 结果 |
|---|---|---|
| AC1 | go build + go test | ✅ |
| AC2 | 前端 tsc + vitest | ✅ 14/100 |
| AC3 | feat 分支 merge main | ✅（本步骤本对话完成） |
| AC4 | main push | ✅（本步骤本对话完成） |
| AC5 | 浏览器症状级实测 | ⏳ 用户后续做 |

## 三、上线建议

合并 main 后，用户应：

1. 拉 main 最新
2. `docker compose -f deployments/docker-compose.yml up -d --build`
3. 看启动日志：cache.NewClient / EnsureLtreeExtension / MigrateSpaceLtreeIndex 等全过
4. 浏览器开 space 模块做 P0 验证（见 parent M1/M2 04-verification.md）
5. （可选）跑 seeder + k6 验 G2/G3

## 四、后续待办（明确为 v2）

| # | 项 |
|---|---|
| 1 | Sentinel 客户端切换 |
| 2 | PgBouncer 切流 |
| 3 | Shadow read 对账 worker |
| 4 | RefCount GC worker（blob orphan） |
| 5 | M2 ydoc → markdown 渲染（sidecar 或前端二选一）|
