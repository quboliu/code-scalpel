# 01 需求分析

## 文档信息

- Task ID: 202605241113-fu3-plate-yjs-collab
- 需求标题: FU3 前端 Markdown 编辑器接入 Yjs / Hocuspocus 协作客户端
- 日期: 2026-05-24
- 负责人: Codex
- 关联需求/工单: FU3

## 1. 需求背景

### 1.1 业务背景

- Space Markdown 编辑器需要逐步接入多人协作能力，后端 M2 已提供协作 token endpoint 与 Hocuspocus WebSocket 服务。

### 1.2 触发原因

- 当前前端只有单人保存、加载和 dirty tracking 链路，需要先补上最小协作客户端入口。

### 1.3 当前痛点

- Markdown 编辑器没有 Hocuspocus provider，也没有 awareness peers 状态。
- 需要避免上线后默认开启协作影响既有保存体验。

## 2. 目标与非目标

### 2.1 目标

- 在 `web/app` 增加 Yjs / Hocuspocus 相关 npm 依赖。
- 新增 `useSpaceCollab` hook：按 `codesetId`、`itemId` 获取 token，创建 Hocuspocus provider，并维护连接状态与 peers。
- Markdown 编辑器新增可选 `collab` prop，保持现有 save / load / dirty tracking 行为不变。
- 在 Space 页面为 Markdown 文件提供默认关闭的协作开关；非 Markdown 编辑器不受影响。

### 2.2 非目标

- 不改 Go service 层。
- 不改 CSV / drawio / excalidraw / d2 / image 等其他编辑器。
- 不强制接入 Plate-Yjs binding；如包不可用或风险较高，降级为 provider + peers badge。
- 不新增单元测试。

## 3. 输入与输出

### 3.1 输入

- 用户输入: 在 Space Markdown 文件界面切换“协作模式: ON / OFF”。
- 系统输入: `codesetId`、当前 Space item id、`NEXT_PUBLIC_HOCUSPOCUS_URL` 或默认 `ws://localhost:1234`。
- 依赖输入: `GET /api/v1/projects/:id/space/items/:itemId/collab-token` 返回协作 token。

### 3.2 输出

- 页面输出: Markdown 编辑器可显示协作状态与 peers 数量。
- 数据输出: 不新增业务存储写入；既有 draft 保存链路保持原样。
- 日志/指标输出: 不新增正式日志或指标。

## 4. 影响范围

### 4.1 涉及模块

- `web/app` 前端 Space Markdown 编辑器。
- Space shell/editor host 的 props 链路。

### 4.2 涉及接口

- 只消费既有 `GET /api/v1/projects/:id/space/items/:itemId/collab-token`。

### 4.3 涉及配置

- 读取 `NEXT_PUBLIC_HOCUSPOCUS_URL`，未配置时默认 `ws://localhost:1234`。

### 4.4 涉及数据/存储

- 不改数据库、存储结构或服务端数据模型。

### 4.5 涉及部署/运维

- 前端依赖变更需更新 lockfile；Hocuspocus 服务沿用现有 docker-compose 配置。

## 5. 约束条件

- 技术约束: Plate v48；`@udecode/plate-yjs` 可能不存在或不稳定，需要可降级。
- 时间约束: 做最小可工作链路，不做完整协同编辑体验。
- 兼容性约束: 协作默认 OFF；关闭协作时 Markdown 保存、加载、dirty tracking 必须如旧。
- 安全/权限约束: token 必须通过后端 endpoint 获取，不在前端硬编码。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Plate-Yjs 包不可用或 API 不匹配 | 编译失败或编辑器行为异常 | 中 | 采用 provider + peers badge 降级，不强绑 Plate |
| 协作 provider 生命周期未清理 | WebSocket 泄漏 | 中 | hook unmount 与关闭协作时调用 `provider.destroy()` |
| token 获取失败 | 协作无法连接 | 中 | status 标记为 `error`，不影响编辑保存 |
| 默认启用协作 | 影响现有用户编辑体验 | 低 | 默认 OFF，用户手动开启 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 协作默认关闭 | Markdown 文件打开后不创建 provider，编辑保存行为如旧 |
| AC-2 | 手动开启协作 | 有 item id 时请求 collab-token 并创建 HocuspocusProvider |
| AC-3 | peers 状态 | awareness 更新后 UI 能显示 peers 数量 |
| AC-4 | 非 Markdown 不受影响 | 其他 file_kind 不传 collab，不改变既有编辑器 |
| AC-5 | 类型检查 | `web/app` 下 `npx tsc --noEmit` 0 错，若历史 type debt 出现则明确过滤说明 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: `@udecode/plate-yjs` 是否可安装和可编译。
- 是否存在阻塞: 暂无；若 npm registry 不可达，则保留 package.json 改动并记录阻塞。
