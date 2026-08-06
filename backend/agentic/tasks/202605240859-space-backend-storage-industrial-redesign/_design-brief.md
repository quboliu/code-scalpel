# Brief：Space 后端存储工业级重设计

## 你的角色

你是一名负责存储/后端架构的资深工程师。请基于下方现状，独立输出一份「工业级 Space 后端存储设计方案」。

**硬约束**：

1. ❌ **不要改任何代码**，本次只产出设计文档
2. ❌ **不要引入云厂商 SaaS**（要求自托管，docker-compose 起得来）
3. ✅ DB 主存继续用 PostgreSQL（不替换）
4. ✅ Go 后端 + Gin + GORM（沿用）
5. ✅ 凭证只走 env / secret，不落代码

## 当前现状（不要怀疑，是事实）

- 4 张表：`project_space_items` / `project_space_revisions` / `project_space_profile_groups` / `project_space_profile_jobs`，GORM AutoMigrate 驱动（没有手写 SQL 迁移）
- 文件内容：**inline 1 MB / upload 5 MB，object 存储未落地**
- 树：**邻接表 parent_id + 冗余 path 字段 + LIKE 子树查询**
- 并发：乐观锁 `base_revision_id`，无 CRDT/OT，无 SSE/WS
- 缓存：**无 Redis**
- 副本/高可用：**无**
- API：`/projects/:id/space/{tree,content,items,upload,items/rename,items/:id/revisions,profile-card,profile-card/status}`
- 部署：docker-compose 只有 postgres + 后端 + 前端 + neo4j（draw 用）
- 已知痛点：大文件不支持、内容压 TEXT、树无缓存、无协作、子树 LIKE 全表扫、单实例不可用、不可观测

## 目标量化指标

| # | 指标 |
|---|---|
| G1 | 单文件 ≥ 100 MB 不退化，≥ 1 GB 不报错 |
| G2 | ≥ 5k QPS GET /tree+content，p99 < 50 ms |
| G3 | ≥ 500 QPS PUT /content，p99 < 200 ms |
| G4 | DB / 对象存储 / 缓存任一宕机不影响读写（最多分钟级降级） |
| G5 | 100 万 items / project，子树查询 p99 < 100 ms |
| G6 | 多人/多端同编无丢失、无脏写 |
| G7 | 至少支持「多人查看实时同步」「多人光标」「Markdown CRDT」其一 |

## 必须正面回答的 8 个维度

请在你的方案中分章节回答，**每个章节都要给出明确选择 + 理由 + 取舍**：

1. **数据模型**：表怎么调？字段加什么？索引怎么改？是否拆表？
2. **内容存储**：inline / object 阈值如何切分？object 用什么协议？路径布局？
3. **并发控制**：乐观锁 + 子树锁定 + 防脏写策略
4. **实时协作**：Y.js / Automerge / OT / 仅广播 / 不做？给出取舍
5. **缓存层**：Redis 是否引入？缓存什么？key 设计？失效策略？一致性模型？
6. **高可用**：DB 副本 + 读写分离 / object 多副本 / 故障切换 / 限流降级
7. **迁移路径**：现网 inline-only 数据如何零停机切到 hybrid？灰度按 project 怎么切？回滚怎么走？
8. **可观测**：必埋指标 / 日志字段 / 慢查询阈值 / 告警规则

## 输出格式

请用中文（新加坡中文），markdown。结构：

```
# Space 后端存储工业级设计（你的代号：codex55 / agy）

## 一、总览（300 字内）
## 二、八维设计（每维一节）
## 三、推荐方案（如果你心里有最强方案）
## 四、风险与回滚
## 五、与现状的差异点清单
```

不限字数，但请尽量"密度高"，少 boilerplate 多事实。

## 协作背景

- 同时还有另两方在独立出方案（claude / codex / agy）
- 我会拿三家方案合并去重、出 2-4 个候选给用户决断
- 你的方案越独特越好（不要刻意求全或求"安全"），让用户能看到不同流派
