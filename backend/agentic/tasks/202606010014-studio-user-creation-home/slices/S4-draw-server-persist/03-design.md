# 03 方案设计

## 文档信息

- Task ID: 202606010457-draw-server-draft-persistence
- 需求标题: Draw 服务端持久化草稿
- 日期: 2026-06-01
- 负责人: Codex

## 1. 设计目标

- Draw 空白启动零服务端写入。
- 首次真实 source 变化才创建服务端 draft。
- 绑定后的所有 source/engine/name 变化写回同一 DiagramSet。
- 深链加载即绑定，不创建副本。
- IndexedDB 不再承担 DrawShell 真源职责。
- 后端保持 owner-gated，新增 engine 更新能力。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 DrawShell 内直接管理 create/PATCH/hash | 文件少，改动直接 | 生命周期复杂，容易把 UI 与持久化细节缠在一起 | 否 |
| B | 新增服务端草稿 hook，由 DrawShell 接入 | 边界清晰，可集中处理懒创建、绑定、防抖、保存状态 | 新增一个 hook 文件 | 是 |
| C | 继续使用 IndexedDB，同步到服务端 | 可保留离线镜像 | 双真源复杂，容易产生冲突 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 Draw 服务端草稿 hook，输入当前 `engine/source` 和 `loadProject`，输出 active diagram id/name/saveStatus/saveNow/bind 语义。
- hook 启动时解析 hash：
  - 优先 `diagram=<id>`。
  - 兼容 `load-diagram=<id>`。
  - GET 成功后 `loadProject(engine, source)`，绑定 active id，并把 hash 规整为 `#diagram=<id>`。
- 无 hash 时不创建服务端资产。
- 当 active id 为空且当前 source trim 后不同于当前引擎 `defaultSource` 时，调用 `POST /diagrams` 创建草稿；创建成功后绑定 id、记录已保存快照、规整 hash。
- active id 存在后，若 `source/engine/name` 相对已保存快照变化，则 1000ms 防抖 `PATCH /diagrams/:id`。
- PATCH 串行执行；已有 PATCH 在途时只标记 queued，结束后按最新本地状态再补一次保存，避免旧请求覆盖新内容。
- Save 按钮改成 flush 当前 pending 保存；无 active id 但已有真实内容时先创建并保存。
- TopToolbar 增加 `saveBadge` slot，显示保存中、已保存、失败。
- 后端 `UpdateDiagramSetRequest` 增 `Engine *string`，`Service.Update` 非空时更新 `engine` 并纳入 reindex 触发。
- `Create` 明确设置 user/AI 创建的 `Status=draft`，避免依赖模型 default active。

### 3.2 选择理由

- 新 hook 能让 IndexedDB 旧模块保留但退出真源路径。
- 懒创建判断集中在 hook 内，方便保证不制造空草稿。
- 深链绑定、hash 规整和 PATCH 快照在同一处管理，可降低重复创建和写错 id 风险。
- 后端只扩展既有 owner-gated Update，不引入新接口。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 后端 engine PATCH | AFK | - | 6 | `go test ./pkg/api/diagramset/...` |
| S-2 | Draw 服务端草稿 hook | AFK | S-1 | 1,2,3,4,6 | 前端构建与代码审阅路径 |
| S-3 | 顶栏保存状态接入 | AFK | S-2 | 5 | 前端构建 |
| S-4 | 文档与验证闭环 | AFK | S-1,S-2,S-3 | 全部 | 04/05 文档 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（前端） | DrawShell 接入服务端草稿 hook | 替换 IndexedDB 真源，保留 SaveAsDialog |
| 代码（前端） | 新 hook 管理懒创建、深链绑定、防抖 PATCH | 统一 `#diagram=<id>`，兼容旧 hash |
| 代码（前端） | DiagramSet update payload 支持 engine | 与后端 DTO 对齐 |
| 代码（前端） | TopToolbar saveBadge | 展示保存状态 |
| 代码（后端） | PATCH DTO/service 支持 engine | owner 可更新 engine |
| 测试 | DiagramSet service 单测 | owner 可 PATCH engine |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `PATCH /diagrams/:id`
- 请求: 增加可选 `engine`，取值为 `mermaid plantuml graphviz d2 markmap excalidraw drawio`
- 响应: 不变，仍返回 `DiagramSetResponse`
- 兼容性: 向后兼容；旧客户端不传 `engine` 行为不变。

### 6.2 数据结构变更

- 无数据库 schema 变更。
- `diagram_sets.engine` 允许通过现有 PATCH 更新。
- 用户创建的 DiagramSet 明确写入 `status=draft`。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: `#load-diagram=<id>` 继续支持，并规整到 `#diagram=<id>`。
- 前端兼容: `SaveAsDialog` 与 `ExportMenu` 保留，另存为仍可创建新副本。
- 数据兼容: 不迁移旧 IndexedDB 数据；旧 IndexedDB 模块不删除。
- 部署兼容: 不需要额外部署脚本。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 懒创建与深链加载竞态 | 深链误建新草稿 | hash 加载期间跳过懒创建，加载成功先绑定快照 | 前端网络请求顺序 |
| 防抖保存失败 | 用户内容只在本地 state | 保存状态标失败，手动 Save 可重试 | PATCH 错误率 |
| engine 变化重置 source | 可能保存 defaultSource | 这是现有 `setEngine` 行为；只有 active 已绑定时保存 engine/source 同步变化 | 用户切引擎后资产内容 |
| 创建后 hash 更新失败 | 刷新不能恢复 | 使用 `history.replaceState` best-effort，不阻断保存 | URL hash |

## 9. 回滚方案

### 9.1 回滚条件

- 前端 build 或后端测试无法通过。
- 自动保存出现明确数据串写或空草稿 spam。

### 9.2 回滚步骤

1. 回退 DrawShell 对服务端草稿 hook 的接入。
2. 保留或回退后端 engine PATCH；若需严格回滚，移除 DTO/service/test 改动。
3. 恢复 `useDrawProject` 为 DrawShell 真源。

### 9.3 回滚影响

- 回滚后 Draw 继续只依赖 IndexedDB，Studio 无法看到未另存为草图。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...`
- `npm run build`（目录 `web/app`）

### 10.2 测试验证

- `go test ./pkg/api/diagramset/...`

### 10.3 冒烟验证

- 静态路径核对：
  - 无 hash 空白进入不调用 create。
  - 首次 source 不等 defaultSource 才 create。
  - active id 存在后 PATCH 同一 id。
  - `#diagram` / `#load-diagram` GET 后绑定并规整 hash。

### 10.4 监控观察点

- `/diagrams` POST 数量是否因打开 Draw 激增。
- `/diagrams/:id` PATCH 错误率。
- Studio draft 列表是否出现异常空内容。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只改 Draw 服务端持久化主链和后端 engine PATCH。
- 需补充事项: primary 后续可用隔离栈 puppeteer 做症状级端到端验证。
