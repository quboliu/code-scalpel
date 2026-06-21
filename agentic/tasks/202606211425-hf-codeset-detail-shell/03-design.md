# 03 方案设计

## 文档信息

- Task ID: 202606211425-hf-codeset-detail-shell
- 需求标题: CodeSet 详情 Shell HF 化重构
- 日期: 2026-06-21
- 负责人: Codex

## 1. 设计目标

- `layout.tsx` 输出 HF model-detail 式实体头 + 横向 tab nav。
- `page.tsx` 保留 overview 功能，同时收敛到 `hf/` 组件和亮底紧凑布局。
- `_components.tsx` 保持导出和签名兼容，仅调整共享展示视觉。
- 黑色主按钮、中性灰、亮底，不引入金/琥珀主题。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 仅改 Tailwind class，不新增局部 helper | 改动最小 | layout 实体头会重复较多 JSX，overview 无法有效复用 HF tag/empty state | 否 |
| B | 保持数据流不变，新增局部纯展示 helper，复用 `hf/Tag`/`hf/EmptyState` | 功能风险低，视觉可统一，局部 helper 不泄露到其他页 | 三个文件 diff 较多 | 是 |
| C | 抽出新的共享 detail shell 组件到 `components/hf` | 可复用性更高 | 超出用户“只改三个 shell 文件”的边界 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 layout 中继续使用现有 project 查询，但把面包屑、项目名、描述、语言 tag、可见性、source type、updated time 和右侧 quick actions 组合为实体头。
- tab nav 使用 HF clone 的 active pill 规则：active `bg-black text-white`，inactive muted + `hover:bg-gray-100`，保留图标和横向滚动。
- overview 页移除重复的大 H1 页头，保留分析/上传主动作区、stats、产物状态、画像、时间线；使用 `Tag` 和 `EmptyState` 统一徽标和空状态。
- `_components.tsx` 中 `WorkspaceTabButton`、summary/timeline/run/artifact 等共享卡片使用中性边框、白底、紧凑圆角、黑 active pill；状态色保留红绿蓝语义，默认/草稿态改为 slate/neutral。

### 3.2 选择理由

- 用户明确要求 presentation only，方案不触碰 API、路由或业务逻辑。
- 局部 helper 能提升可读性，但不会新增文件或扩展改动范围。
- active pill 与参考实现一致，视觉更接近 HF detail nav。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | layout 实体头与 tab nav HF 化 | AFK | — | 1,2,3 | 静态检查 tabs href/active 逻辑未删，视觉 class 符合 HF |
| S-2 | overview 主 tab HF 化 | AFK | S-1 | 1,2,3 | 静态检查查询/mutation/UploadDialog 保留 |
| S-3 | `_components.tsx` 共享展示兼容收敛 | AFK | — | 4 | 静态检查 export 列表和 props 签名未变 |
| S-4 | 最小验证与交付文档 | AFK | S-1,S-2,S-3 | 1,2,3,4 | `git diff --check`、目标文件/导出审阅 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | codeset detail shell 视觉 | 保持现有数据流和路由，调整 header/tab/content frame |
| 代码（模块/接口级） | overview 视觉 | 使用 `hf/Tag`、`hf/EmptyState`，减少金色状态主题 |
| 代码（模块/接口级） | 共享组件视觉 | 不改导出/签名，调整 Tailwind class |
| 接口 | 无 | 不改请求/响应 |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不改部署 |
| 文档 | 任务闭环文档 | 按 AGENTS.md 要求落盘 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 完全沿用现有前端 API 契约。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 保持原有 tab href、query key、mutation 行为。
- 前端兼容: `_components.tsx` 导出和 props 签名保持不变。
- 数据兼容: 无数据结构变化。
- 部署兼容: 无部署变化。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 满屏子页高度受新增 header 影响 | 图谱/文件/Space 滚动异常 | 保留 full-content 页父链 `flex-1 overflow-hidden`，仅 header/nav 在 shrink 区域 | reviewer 截图 files/graph/space |
| 功能按钮视觉变更后难以发现 | 用户找不到分析/上传 | layout 右侧保留 graph/files quick actions，overview 保留分析/上传主动作 | reviewer 概览截图 |
| 共享组件视觉影响其他 tab | 下游页面视觉变化 | 只改中性样式，不改布局契约和 props | reviewer 打开多个 tab |

## 9. 回滚方案

### 9.1 回滚条件

- detail 页 build 失败。
- 任一 tab 链接消失或 active 状态错误。
- files/graph/space 满屏页滚动明显异常。

### 9.2 回滚步骤

1. 回退本任务对三个 shell 文件的修改。
2. 保留或删除本任务文档按维护者决定处理。
3. 由 reviewer 重新构建并截图确认恢复。

### 9.3 回滚影响

- 回滚后恢复旧视觉，不影响数据或后端状态。

## 10. 验证方案

### 10.1 构建验证

- 用户明确禁止运行 build/npm，因此不执行构建。

### 10.2 测试验证

- 不运行 npm/test。执行静态文本检查和 `git diff --check`。

### 10.3 冒烟验证

- 本地不启动服务。由 reviewer build/deploy/screenshot 详情页和多个 tab。

### 10.4 监控观察点

- 浏览器 console error。
- detail header 在中英文、长项目名、窄屏下的换行。
- graph/files/space tab 的滚动与 frame。

## 11. 设计结论

- 是否可实施: 可实施。
- 实施边界: 仅三个 shell 文件和任务文档。
- 需补充事项: 无。
