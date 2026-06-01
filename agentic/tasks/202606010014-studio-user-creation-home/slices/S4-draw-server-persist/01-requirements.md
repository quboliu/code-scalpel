# 01 需求分析

## 文档信息

- Task ID: 202606010457-draw-server-draft-persistence
- 需求标题: Draw 服务端持久化草稿
- 日期: 2026-06-01
- 负责人: Codex
- 关联需求/工单: 用户指定 S4

## 1. 需求背景

### 1.1 业务背景

Draw 工作台目前主要把创作项目保存在浏览器 IndexedDB。Studio「我的创作之家」只读取服务端资产，因此用户在 Draw 中创建但未另存为的草图不会进入 Studio，也不能跨设备恢复。

### 1.2 触发原因

S4 要让 Draw 的用户创作从首次实际编辑开始成为服务端 owner-scoped `DiagramSet` 草稿，和 Doc 工作台的服务端自动保存模型保持一致。

### 1.3 当前痛点

- IndexedDB 是当前真源，换设备或清浏览器数据会丢失。
- Studio 无法看到 Draw 草图，除非用户手动「另存为」。
- `#load-diagram=<id>` 只灌入 source，不绑定后续 PATCH，编辑后不会写回原资产。

## 2. 目标与非目标

### 2.1 目标

- Draw 无服务端 id 时保持空白，不创建空草稿。
- 首次 source 相对当前引擎 `defaultSource` 发生真实变化时，懒创建 owner-scoped `DiagramSet`。
- 创建后绑定 active id，并将 hash 规整为 `#diagram=<id>`。
- `source`、`engine`、`name` 变化后约 1000ms 防抖 PATCH 到同一个服务端 `DiagramSet`。
- 兼容 `#diagram=<id>` 与旧 `#load-diagram=<id>` 深链，命中后绑定原资产。
- 顶部工具条显示保存中、已保存、失败状态。
- 后端 `PATCH /diagrams/:id` 支持更新 `engine`。

### 2.2 非目标

- 不改变 Studio `+New` 跳转行为。
- 不做 Doc 工作台改动。
- 不改变 publish、可见性、版本发布逻辑。
- 不删除 `persistence.ts`。
- 不引入 Docker、网络依赖或提交 commit。

## 3. 用户故事

1. 作为 Draw 用户，我希望进入空白 Draw 时不会立即创建资产，以便 Studio 不出现空草稿垃圾。
2. 作为 Draw 用户，我希望首次编辑草图后自动出现在 Studio，以便之后能从「我的创作之家」继续编辑。
3. 作为 Draw 用户，我希望继续编辑时自动保存到同一条草稿，以便刷新或换设备后保留最新内容。
4. 作为 Studio 用户，我希望点击现有图集进入 Draw 后继续编辑原资产，以便不会意外另建副本。
5. 作为 Draw 用户，我希望看到保存状态，以便知道自动保存是否成功。
6. 作为系统维护者，我希望 `engine` 和 `source` 一起服务端持久化，以便切换引擎后 Studio 与深链能恢复正确渲染。

## 4. 输入与输出

### 4.1 输入

- 用户输入: Draw 编辑、画布拖动、引擎切换、模板插入、AIChat 生成 source、保存按钮。
- 系统输入: URL hash 中的 `diagram` 或 `load-diagram` id、当前用户 JWT、引擎默认 source。
- 依赖输入: `POST /diagrams`、`GET /diagrams/:id`、`PATCH /diagrams/:id`。

### 4.2 输出

- 页面输出: Draw 当前画布、URL hash、保存状态徽标。
- 接口输出: owner-scoped `DiagramSet` 草稿，后续 PATCH 更新同一 id。
- 数据输出: `diagram_sets` 中 user-owned draft，`published_version_no = NULL`。

## 5. 影响范围

### 5.1 涉及模块

- Draw 工作台生命周期与自动保存。
- DiagramSet 前端 API helper。
- DiagramSet 后端 DTO 与 service update。

### 5.2 涉及接口

- `POST /diagrams`
- `GET /diagrams/:id`
- `PATCH /diagrams/:id`

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- `diagram_sets.engine` 可通过 PATCH 更新。
- 新建用户 Draw 草稿保持 owner-scoped、source_kind=user、status=draft、published_version_no=NULL。
- IndexedDB 降级为非真源，本任务不作为加载或保存依赖。

### 5.5 涉及部署/运维

- 无部署脚本改动。

## 6. 约束条件

- 技术约束: 前端 TS 严格，`web/app` 下 `npm run build` 必须通过。
- 后端约束: `go build ./...` 与 `go test ./pkg/api/diagramset/...` 必须通过。
- 兼容性约束: 旧 `#load-diagram=<id>` 必须继续可用。
- 安全/权限约束: PATCH 保持 owner-gated，不放宽 DiagramSet 可见性。
- 操作约束: 禁 Docker、禁网络、不要 commit。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 初始默认 source 被误判为用户编辑 | 空草稿 spam | 中 | 与当前引擎 `defaultSource` trim 后比较，只有真实变化才懒创建 |
| 深链加载后触发二次创建 | 覆盖或复制资产 | 中 | 深链 GET 成功后先绑定 active id，再设置已保存快照 |
| 防抖 PATCH 写到旧 id | 数据串写 | 低 | 保存时以 active id 与快照为准，绑定变化清理旧 timer |
| 引擎 PATCH 未落库 | Studio 恢复渲染错误 | 中 | DTO/service 增 engine 更新并补单测 |
| 保存失败无反馈 | 用户误以为已保存 | 中 | 顶栏 save badge 显示失败 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 空白进入不创建草稿 | 无 diagram hash 且 source 等于 defaultSource 时不调用 POST | 1 |
| AC-2 | 首次真实编辑懒创建 | source 首次不同于 defaultSource 后 POST 一条 user draft，并绑定 hash | 2 |
| AC-3 | 继续编辑 PATCH 同一条 | active id 存在后 source/engine/name 防抖 PATCH 同一 id | 3, 6 |
| AC-4 | 深链绑定 | `#diagram=<id>` 与 `#load-diagram=<id>` GET 后绑定原 id，并规整 hash | 4 |
| AC-5 | 保存状态可见 | TopToolbar 可显示保存中、已保存、失败 | 5 |
| AC-6 | 后端 engine PATCH | owner 可通过 `Service.Update` 修改 engine，跨用户仍不可改 | 6 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无；用户已给定关键设计决策。
- 是否存在阻塞: 无。
