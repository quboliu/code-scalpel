# 01 - 需求分析（M1+M2 Follow-ups）

- Task ID：202605241104-space-storage-followups
- 日期：2026-05-24
- 任务级别：A 级（多模块小规模 + 一处 P 级前端依赖）
- Parent：`tasks/202605240923-space-storage-m1-foundations/` 和 `tasks/202605241047-space-storage-m2-collab/` 的遗留

## 一、需求背景

M1 和 M2 实施时明确留了 4 项 follow-up（详见各自 05-delivery.md 第 4 节）。用户决定在合并到 main 之前先把这些做掉。

## 二、范围

| # | 项 | 谁 | 备注 |
|---|---|---|---|
| FU1 | Service 层 GetTree/GetContent 接 Redis cache + AfterCommit 失效 | claude | M1 时 cache client 已 wire 到 router 但 service 没读 cache |
| FU2 | server /health endpoint + docker-compose healthcheck | claude | hocuspocus depends_on service_healthy 首次启动会 flap |
| FU3 | 前端 Plate editor 接 Yjs / Hocuspocus | codex | 评估后实施 |
| FU4 | 1M items seeder 脚本（不真跑，只交付脚本） | claude | k6 fixture 缺口 |

## 三、目标

- ✅ FU1：GetTree/GetContent 缓存命中；写后 DEL；singleflight 防击穿
- ✅ FU2：server healthcheck 通过；hocuspocus 不卡
- ✅ FU3：前端能拉 collab-token + 连 Hocuspocus；默认关闭，UI toggle 控制
- ✅ FU4：seeder 脚本就绪（不跑，等用户授权）

## 四、非目标

- ❌ 真跑压测（用户明确"先不做实测，先把 follow-up 做完合并 main 再实测"）
- ❌ Sentinel 客户端切换（v2）
- ❌ PgBouncer 切流（v2）

## 五、验收

| AC | 项 | 结果 |
|---|---|---|
| AC1 | go build + go test 全过 | ✅ |
| AC2 | web/app npx tsc + vitest 全过 | ✅ 14/100 |
| AC3 | feat 分支 → main rebase / merge 成功 | ✅ |
| AC4 | main push 远端 | ✅ |
