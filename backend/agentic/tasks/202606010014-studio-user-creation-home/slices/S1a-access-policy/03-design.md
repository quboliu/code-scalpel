# 03 方案设计

## 文档信息

- Task ID: 202606010203-diagramset-access-policy
- 需求标题: DiagramSet 统一访问控制与跨用户 IDOR 修复（S1a）
- 日期: 2026-06-01
- 负责人: Codex

## 1. 设计目标

- 把 DiagramSet 访问控制落在 service 查询层，不依赖 handler 调用方自律。
- 保持 S1a 边界：public 只代表 builtin；published 快照留给 S1b。
- 跨用户私有访问统一表现为 not found。
- builtin 保持共享模板可读，但写操作仍不可变。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 每个方法内手写 `owner_id` / `source_kind` 条件 | 改动局部直接 | 容易漏路径，S1b 扩展成本高 | 否 |
| B | service 层抽集中 scope helper，读写方法复用 | 策略集中，便于 S1b 改 public 定义 | 需要改多个方法签名与调用点 | 是 |
| C | 只在 handler 层拦截 owner | HTTP 路径看似简单 | service 被内部调用时仍可绕过，不修根因 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增集中 helper：
  - `publicScopeWhere()`：S1a 返回 `source_kind = 'builtin'`，注释标明 S1b 扩展点。
  - `visibleScopeWhere(userID)`：`public OR owner_id = userID`。
  - `applyVisibleScope(query, userID)`：统一套读条件。
  - `getOwnedForWrite(userID, id)`：写路径统一查父图；不存在或非 owner 返回 `ErrNotFound`，builtin 返回行后由调用方继续映射 `ErrBuiltinReadOnly`。
- service 方法签名增加 `userID uuid.UUID`：
  - `List(userID, filter)`
  - `Get(userID, id)`
  - `ThumbnailRef(userID, id)`
  - `Update(userID, id, req)`
  - `Delete(userID, id)`
  - `EnqueueReindex(userID, id)`
  - `Search(userID, req)`
  - versions service 同步加 userID。
- 读路径：
  - `List`、`Get`、versions 读取、heuristic search、vector search、style reference load、thumbnail 均按 visible scope。
- 写路径：
  - `Update`、`Delete`、`CreateVersion`、`EnqueueReindex` 必须 owner；builtin 写仍返回 `ErrBuiltinReadOnly`。
- handler：
  - 已鉴权路由提取 `userID` 并传 service。
  - unauth thumbnail 以 `uuid.Nil` 进入 service，S1a 下只允许 public builtin 缩略图。
- 外部 Go 调用：
  - doccreation 创建 AI diagram 后立即由同一 user 创建版本，传入创建者 `userID`。
  - drawchat 从 handler 透传 userID 到 service，用于 `@diagram` 解析。
  - generic drawtools 如无用户上下文，保守 public-only。

### 3.2 选择理由

- service 层是 HTTP 与内部 Go 调用的共同边界，最适合承载访问控制。
- 集中 helper 可避免 S1b 增加 published public 条件时散改多处。
- `ErrNotFound` 语义符合不泄漏资源存在性的安全要求。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 增加 IDOR 回归测试 | AFK | — | 1,2,3,4 | `go test ./pkg/api/diagramset/...` 红灯后绿灯 |
| S-2 | service 统一 scope 与签名 | AFK | S-1 | 1,2,3,4 | service 单测覆盖错误语义 |
| S-3 | handler 与 Go 调用点透传 userID | AFK | S-2 | 1,3 | `go build ./...` |
| S-4 | 验证与交付文档 | AFK | S-3 | 4 | 记录 build/test 结果 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | diagramset service 签名加 userID | 访问控制落在 service |
| 代码（模块/接口级） | 读写 scope helper | 集中 owner/public/visible |
| 代码（模块/接口级） | handler 透传 userID | 保持 HTTP 错误映射 |
| 代码（测试） | service IDOR 测试 | 覆盖跨用户与 builtin |
| 接口 | HTTP API 不变 | 只改变 Go 内部签名 |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不改部署 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- HTTP 路径、请求、响应保持兼容。
- Go service 方法签名增加 `uuid.UUID` 类型的当前用户参数。

### 6.2 数据结构变更

- 无 schema 或 migration 变更。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: HTTP 层兼容；Go 内部调用点需编译适配。
- 前端兼容: 本片不改前端。私有 thumbnail URL 在 unauth `<img>` 请求下会返回 404，这是为停止泄漏的安全收窄；后续展示私有缩略图需要独立方案。
- 数据兼容: 使用现有列，不需回填。
- 部署兼容: 正常 Go build/test。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 查询漏套 visible scope | 私有图继续泄漏 | 读路径统一从 helper 进入；新增测试覆盖核心 IDOR | 404/200 行为、测试 |
| 写路径先判断 owner 再判断 builtin 可能改变 builtin 错误语义 | builtin 写返回 404 而非既有 forbidden | 写 helper 先按 id 取行，builtin 优先 `ErrBuiltinReadOnly` | 单测/handler 行为 |
| thumbnail 无用户上下文 | 私有 thumbnail 无法通过 `<img>` 加载 | S1a 保守 public-only，标为后续决策 | 交付文档标注 |
| generic agent drawtools 无 user scope | 无法读用户私有图作模板 | 保守 public-only，避免泄漏；后续若要开放需注入 session userID | agent 工具结果 |

## 9. 回滚方案

### 9.1 回滚条件

- build/test 阻塞且无法在 S1a 边界内修复。
- 发现 access scope 导致 builtin 公共模板不可读。

### 9.2 回滚步骤

1. 回退本任务的 Go 代码改动。
2. 保留任务文档记录未闭环原因。
3. 重新设计更窄的 access policy 接入点。

### 9.3 回滚影响

- 回滚会恢复已确认 IDOR，不建议上线回滚后版本。

## 10. 验证方案

### 10.1 构建验证

- 执行 `go build ./...`。

### 10.2 测试验证

- 执行 `go test ./pkg/api/diagramset/...`。
- 新增测试覆盖用户 B 访问用户 A 私有图、builtin 可读、owner 自读写删。

### 10.3 冒烟验证

- 本任务禁止 live stack / Docker，不做真实端点冒烟；以 service 层单测和全仓 build 作为本片验证。

### 10.4 监控观察点

- 生产请求中 `/diagrams/:id`、`PATCH /diagrams/:id`、`DELETE /diagrams/:id` 的 404 比例。
- thumbnail 404 比例，尤其私有图卡片预览。
- agent/drawchat `@diagram` 解析失败率。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只做 DiagramSet access policy 与必要 Go 编译适配；不做 S1b published 快照。
- 需补充事项: 私有 thumbnail 的 authenticated delivery 需要后续独立设计。
