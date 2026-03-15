# 需求分析：基于 PostgreSQL LISTEN/NOTIFY 的架构优化

## 需求背景

当前平台存在两处核心延迟瓶颈：
1. Worker 以 5s 间隔轮询任务队列，新任务提交后最长需等 5s 才开始处理
2. API 缓存仅依赖 TTL 失效（graph 2min，insights 10min），Worker 完成任务后用户最长需等 10min 才能看到新数据

## 目标

1. 利用 PostgreSQL 原生 LISTEN/NOTIFY 机制，将队列等待从 5s 轮询降至亚秒级事件驱动
2. Worker 完成任务后通过 NOTIFY 通知 API Server 立即失效对应项目缓存
3. 不引入新的中间件依赖

## 非目标

- 不引入 Redis 或其他消息中间件
- 不修改分布式限流（当前单实例部署，内存限流足够）
- 不修改前端
- 不修改分析器逻辑

## 输入输出

- 输入：现有代码库
- 输出：优化后的代码

## 影响范围

| 模块 | 影响 |
|------|------|
| pkg/queue | 新增 LISTEN/NOTIFY 支持 |
| pkg/worker | 使用通知替代轮询等待 |
| pkg/api/graph/service | 订阅缓存失效通知 |
| cmd/server/main | 启动缓存失效监听 |

## 约束条件

- 不新增外部依赖（仅使用 PostgreSQL 和现有 Go 库）
- 保留轮询作为超时回退，确保 NOTIFY 丢失时不会永久阻塞
- 不改变现有 API 接口

## 风险点

- PostgreSQL LISTEN 需要独立的数据库连接（非连接池连接）
- NOTIFY payload 有 8000 字节限制（仅传 projectID 足够）

## 验收标准

1. Worker 无任务时等待 NOTIFY 通知，收到通知后立即轮询
2. 新任务入队时触发 NOTIFY
3. Worker 完成任务后触发 NOTIFY，API 立即失效对应缓存
4. NOTIFY 不可用时回退到现有轮询行为
5. 编译通过
