# 05 交付总结与闭环

- **task-id**：202607051655-ratelimit-quota-seam
- **状态**：已闭环（评审债务 D11 限流部分清账，A8 完成）

## 变更说明

1. 新包 `pkg/ratelimit`：`Store.Allow → Decision{Allowed, FailOpen}` 判定 seam；`InProcessStore`（原令牌桶逐字平移）与 `RedisStore`（Lua 原子桶，hash{tokens,last_refill_ms} + PEXPIRE 补满时间×2、下限 60s）；`QuotaStore` 预留接口 + Noop（A3/计费时代的既定 seam）；
2. 故障语义（组长定稿）：Redis 故障 = **降级进程内判定**并标记 FailOpen——限流既不成为可用性故障点、也绝不因后端故障丢失爆破防护；
3. `pkg/cache.Client.RunScript` 窄脚本口（noop 返回哨兵错误恒走降级）+ `IsNoop`；
4. middleware 薄适配保形（429 JSON / HTTPRateLimitedTotal 不变）+ 新 metric `HTTPRateLimitFailOpenTotal{scope}`；
5. `RATE_LIMIT_BACKEND=auto|memory|redis`（默认 auto：Redis 可用即分布式）；router 四调用点共享一个 store；
6. test-only 依赖 miniredis v2.38。

## 部署与症状级验证终态

（合入后回填）

## 遗留交接

- QuotaStore 接消费者（配额执行/计费）→ A3 / Phase 2；
- files 进程 cache、SSE 分发等其余进程内状态 → Phase 1 P1-2。
