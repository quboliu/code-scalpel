# 03 方案设计

## 文档信息

- Task ID: 202606041025-cody-composer-actions
- 需求标题: Cody 三形态 Composer 能力与会话复制补齐
- 日期: 2026-06-04
- 负责人: Codex

## 1. 设计目标

- 让 Cody 三种用户形态具备一致的基础会话动作：新会话、复制全会话。
- 让快捷横条复用共享 Composer 的 `@` / `/` 语义，不另造输入逻辑。
- 让 `@` 水合上下文继续喂给 LLM，但不直接进入人读历史展示。
- 控制变更面，不做 schema 迁移，不重做全站 Composer。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 bar 继续使用纯 input，单独实现 `@` / `/` | 改动小 | 会制造第二套 Composer 行为，违背 ADR 0015 | 否 |
| B | 给共享 Composer 增加 compact 变体，bar/panel/fullscreen 共用同一组件 | 统一能力和负载契约，复用 registry | 需要调整 Composer 样式参数 | 是 |
| C | 修改 AgentLoop 持久化 display query，历史不存水合正文 | 展示天然干净 | 未来 LLM 历史会失去当轮水合上下文 | 否 |
| D | 保持持久化完整 query，只在 LoadDisplayMessages 投影层剥离水合块并生成引用摘要 metadata | LLM 历史完整，UI 干净，无 schema 迁移 | 需要解析既有分隔块 | 是 |

## 3. 最终方案

### 3.1 方案说明

- 共享 Composer 增加 `variant`，默认 `default` 保持现状，`compact` 用于 Cody bar。
- Cody bar 使用同一组 `composerDraft` / `composerRefs` / `composerCommand` 和 `codyRegistry`，Enter 发送后展开为 panel。
- Cody 统一抽出 header action：新会话、复制全会话、展开/收起/全屏等在 bar、panel、fullscreen 中分别放到对应位置。
- 复制全会话用当前展示消息按 `User:` / `Cody:` 文本分段；不复制内部水合块。
- 后端新增展示投影 helper：识别 `composeAskQuery` 产生的命令块、引用块和 `【用户问题】`，返回清理后的用户问题和引用摘要 metadata。
- 前端消息气泡读取 `AdvisorMessage.metadata` 中的引用摘要，渲染紧凑 chip；无 metadata 时只显示正文。

### 3.2 选择理由

- 与 ADR 0015 的“单一共享 Composer + 注入式 registry”一致。
- 与 ADR 0016 的“全轨迹保真”一致：存储仍保留 LLM 真实输入。
- 无 schema 变更，回滚简单。
- 可修复历史中已经持久化的展开正文，不只修未来消息。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Cody bar 接入 compact Composer | AFK | — | US-1 | 前端构建 + 手动/冒烟输入 `@` `/` |
| S-2 | 三形态新会话和复制全会话 | AFK | — | US-2, US-3 | 前端构建 + DOM 冒烟 |
| S-3 | panel/fullscreen 单条复制一致化 | AFK | S-2 | US-4 | 前端构建 + DOM 冒烟 |
| S-4 | `@` 水合正文展示剥离 | AFK | — | US-5 | Go 单测覆盖持久化历史投影 |
| S-5 | 症状级前端验证 | AFK | S-1..S-4 | 全部 | 本地 dev server + Puppeteer 截图/DOM/console |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Cody UI | 补齐 bar/panel/fullscreen 动作入口和复制逻辑 |
| 代码（模块/接口级） | Composer | 增加 compact 变体，不改变负载契约 |
| 代码（模块/接口级） | Advisor message display | 支持 reference metadata chip 和单条 copy |
| 代码（模块/接口级） | Conversation display projection | 清理水合块，生成引用摘要 metadata |
| 接口 | AdvisorMessage metadata | 复用既有 string 字段，响应可包含 `references` 摘要 |
| 配置 | 无 | 无 |
| 部署 | 无 | 常规发布 |
| 文档 | task 文档 | 按仓库流程交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `/api/v1/advisor/conversations/:id`
- 请求: 不变。
- 响应: `messages[].metadata` 可包含 `{"references":[{"kind":"document","label":"标题"}]}`。
- 兼容性: 加法式；旧前端忽略 metadata 不受影响。

### 6.2 数据结构变更

- 不改数据库。
- 前端新增轻量 display metadata 解析类型。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 老消息无分隔块时原样显示。
- 前端兼容: `Composer` 默认 variant 保持现状。
- 数据兼容: 既有已污染历史可通过展示投影修复。
- 部署兼容: 无迁移。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| Compact Composer 在 bar 里超高 | 快捷框遮挡页面 | 使用单行 row 与 `rows=1`，保留宽度 resize |
| metadata 解析失败 | chip 缺失 | 失败时 metadata 为空，正文仍可显示 |
| 剥离规则误伤 | 用户问题被截断 | 只处理固定 sentinel；单测覆盖命令+引用+无注入 |

## 9. 回滚方案

### 9.1 回滚条件

- Cody 无法发送消息。
- 历史展示丢失用户正文。
- 快捷横条严重遮挡或布局破裂。

### 9.2 回滚步骤

1. 回退本任务 commit。
2. 重新构建前端与后端。
3. 重新跑 Cody 基础聊天冒烟。

### 9.3 回滚影响

- 回到当前缺能力与 `@` 展开正文的状态；不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go test ./pkg/agent`
- `npm run lint` 或项目可用前端检查命令。

### 10.2 测试验证

- Go 单测覆盖 `composeAskQuery` 展示剥离 helper 和 `LoadDisplayMessages`。
- 前端至少通过 TypeScript/Next lint 或构建检查。

### 10.3 冒烟验证

- 启动本地 dev server。
- Puppeteer 检查 Cody bar/panel/fullscreen 的新会话、复制全会话、Composer 输入、history 不展开正文的 DOM 症状。

### 10.4 监控观察点

- 浏览器 console error。
- advisor history response 中 user message 是否仍包含 `【本轮引用的资源（@）】`。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 前端 Cody + Composer 小扩展，后端展示投影 helper；不改 schema。
- 需补充事项: 无。
