# 03 方案设计

## 文档信息

- Task ID: 202605241113-fu3-plate-yjs-collab
- 需求标题: FU3 前端 Markdown 编辑器接入 Yjs / Hocuspocus 协作客户端
- 日期: 2026-05-24
- 负责人: Codex

## 1. 设计目标

- 以最小侵入方式接入 Hocuspocus provider 和 awareness peers。
- 协作默认关闭，关闭时不改变 Markdown 的保存、加载、dirty tracking。
- Plate-Yjs binding 不作为强依赖路径；若无法安全使用，则明确降级到 peers badge。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 直接将 Plate editor 绑定到 Yjs document | 协作编辑能力更完整 | `@udecode/plate-yjs` 可用性未知，API 风险高，可能破坏现有 draft 保存链路 | 否 |
| B | 先接 HocuspocusProvider 和 awareness，Markdown editor 显示 peers badge，保存链路不变 | 最小可工作、风险低、默认关闭 | 暂不实现真正多人同步文本 | 是 |

## 3. 最终方案

### 3.1 方案说明

- `package.json` 增加 `yjs`、`@hocuspocus/provider` 和降级用 `y-protocols` 依赖。
- 新增 `useSpaceCollab`：
  - `enabled=false` 或 `itemId=null` 返回 disabled handle。
  - enabled 时请求 collab-token endpoint。
  - token 成功后创建 `HocuspocusProvider({ url, name: itemId, token })`。
  - 订阅 provider status 和 awareness update，维护 `status` 与 `peers`。
  - unmount、关闭协作或切换 item 时 destroy provider。
- `MarkdownEditor` 增加可选 `collab` prop，只显示右上角协作 badge，不接入 Plate-Yjs binding。
- `SpaceEditorHost` 将可选 `collab` 只传给 MarkdownEditor。
- `SpaceShell` 增加 `collabEnabled` 状态和 toolbar 附近按钮，默认 OFF；仅 Markdown 且有 item id 时启用 hook。

### 3.2 选择理由

- 用户明确要求渐进式和不破现有保存 / 加载 / dirty tracking。
- 当前依赖中没有 Plate-Yjs，本地无法确认其 v48 API；直接绑定风险高。
- provider + awareness 已覆盖最小链路：token、WS provider、peers、生命周期。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 新增 `use-space-collab.ts` | 封装 token fetch、provider、awareness peers、destroy |
| 代码 | 修改 `MarkdownEditor.tsx` | 增加可选 `collab` prop 和 peers badge |
| 代码 | 修改 `SpaceEditorHost.tsx` | 只对 Markdown 传递 collab |
| 代码 | 修改 `SpaceShell.tsx` | 增加协作开关和 hook 调用 |
| 配置 | 修改 `web/app/package.json` | 增加协作依赖 |
| 文档 | 新增任务交付文档 | 记录分析、设计、验证和闭环 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 路径: 无新增接口，只消费既有 `/api/v1/projects/${codesetId}/space/items/${itemId}/collab-token`。
- 请求: GET。
- 响应: 前端兼容 `{ token: string }`，也兼容直接返回字符串。
- 兼容性: token 请求失败只影响协作状态，不影响编辑和保存。

### 5.2 数据结构变更

- 新增前端类型 `SpaceCollabHandle`，不改变后端数据结构。

### 5.3 配置变更

- 读取 `NEXT_PUBLIC_HOCUSPOCUS_URL`；无环境变量时使用 `ws://localhost:1234`。

## 6. 兼容性影响

- 向后兼容: 协作默认 OFF，关闭时不创建 provider。
- 前端兼容: MarkdownEditor 新 prop 可选，既有调用可继续工作。
- 数据兼容: 不改数据模型。
- 部署兼容: 前端新增 npm 依赖，需要 lockfile 同步。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| npm 安装失败 | lockfile 无法更新或类型检查缺依赖 | 记录阻塞；能安装则更新 lockfile | npm install 输出 |
| provider status 事件类型与预期不同 | 状态显示不准确 | 采用窄化和兜底状态 | UI badge 状态 |
| awareness state 结构不统一 | peers 列表为空或 userId 不稳定 | 兼容 `user.id`、`userId`、clientId | peers badge 数量 |
| 协作开启后影响保存 | 用户编辑异常 | 不改变 draft/setDraft/save 逻辑，协作仅附加 provider 和 badge | Markdown 保存冒烟 |

## 8. 回滚方案

### 8.1 回滚条件

- 前端编译无法通过且无法通过降级修复。
- 协作关闭时 Markdown 保存、加载或 dirty tracking 发生回归。

### 8.2 回滚步骤

1. 移除 `use-space-collab.ts`。
2. 回退 `MarkdownEditor.tsx`、`SpaceEditorHost.tsx`、`SpaceShell.tsx` 中的 collab 传参和 UI。
3. 从 `web/app/package.json` 与 lockfile 移除新增协作依赖。

### 8.3 回滚影响

- 回滚后 FU3 协作入口不可用，但现有 Markdown 单人编辑恢复到原状态。

## 9. 验证方案

### 9.1 构建验证

- 在 `web/app` 下执行 `npx tsc --noEmit`。

### 9.2 测试验证

- 本任务不新增 vitest；按需求不写单测。

### 9.3 冒烟验证

- 启动前端，确认无新 console error。
- 协作默认 OFF 时打开 Markdown，编辑 draft 并保存，确认既有行为不变。
- ON 时确认 token 请求、provider 状态和 peers badge。

### 9.4 监控观察点

- 浏览器 console 是否有 provider/token 错误。
- Network 中 collab-token 请求是否成功。
- Hocuspocus WebSocket 是否建立连接。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 只做 provider + awareness peers badge；明确降级到 peers badge。
- 需补充事项: 若后续要真正协同编辑内容，需要独立任务验证 Plate-Yjs v48 API 与现有 draft 保存模型的关系。
