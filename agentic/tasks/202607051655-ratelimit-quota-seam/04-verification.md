# 04 部署与验证

- **task-id**：202607051655-ratelimit-quota-seam

## 单元与构建（worktree 实测）

| 项 | 结果 |
| --- | --- |
| `go build ./...` + `go vet`（ratelimit/middleware/cache） | 通过 |
| `go test ./pkg/{ratelimit,api/middleware,cache,metrics} ./internal/config -count=1 -race` | 5 包全绿 |
| 进程内语义表（burst 耗尽/补充/上限/多 key） | 绿 |
| **真 Lua**（miniredis 引擎执行 redisTokenBucketScript）：三放一拒 / FastForward 恢复 / TTL>0 / 健康路径 FailOpen=false | 绿 |
| 真 Lua × 进程内跨实现对账（小数 rps/跨秒/多 key 同判定序列） | 绿 |
| 故障注入：Redis 错误 → 降级进程内判定（耗尽桶拒绝 + FailOpen；新 key 放行 + FailOpen） | 绿 |

## Review 轨迹

- codex 一轮实施接口/双实现/接线，自验绿；沙箱禁网无法拉 miniredis，诚实上报；
- **组长 review 修正一处安全缺陷**：codex 的 failOpen 调 fallback 却丢弃判定、恒放行——Redis 故障期间 auth 爆破防护归零（攻击者可靠打挂 Redis 解除限流）。修正为**降级进程内判定**（FailOpen 仅标注判定来源），测试契约同步更新；
- codex 二轮补 miniredis 真 Lua 测试（组长先行 go get 依赖）；其自开的冗余任务目录已并档删除。

## 部署与症状级验证（主栈）

见 05 终态回填。
