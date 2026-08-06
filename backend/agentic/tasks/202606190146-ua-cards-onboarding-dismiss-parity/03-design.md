# 03 方案设计

## 文档信息

- Task ID: 202606190146-ua-cards-onboarding-dismiss-parity
- 需求标题: 对齐 Cards 视图 onboarding / guided overlay 的 UA 关闭持久化行为
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 把 Cards onboarding 的“是否自动显示”和“当前步骤”收敛为稳定前端本地状态契约。
- 保持旧 dismissed key 兼容，避免已关闭用户重新被打扰。
- 不改 CardsGraphView / CardsSidebar 主体逻辑。
- 用目标测试锁定关闭持久化、步骤持久化、手动重开与异常降级。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 所有关闭路径都调用现有 `dismissOnboarding(true)`，只修关闭反复弹出 | 改动最小 | 不能覆盖“下一步状态稳定持久”，localStorage 异常仍未保护 | 否 |
| B | 扩展 hook 管理 dismissed + step，overlay 接收受控 step 与关闭/步骤回调 | 状态契约清晰，测试接缝好，不动图视图主体 | 需要调整 overlay props 与唯一调用点 | 是 |
| C | 引入全局 store 管理 onboarding | 可跨组件共享 | 对当前问题过重，扩大影响面 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 onboarding hook 中集中读取/写入 localStorage。
- 继续识别旧 key `ua-cards-onboarding-dismissed=1`；新增步骤 key 记录当前 step index。
- `openOnboarding()` 只负责手动打开，不清除 dismissed 状态，确保用户主动复习可用但不会恢复自动弹出。
- `dismissOnboarding()` 默认持久关闭自动 onboarding；Esc、遮罩点击、关闭按钮、完成与“不再显示”都走同一关闭契约。
- overlay 改为受控步骤组件：步骤索引由 hook 提供，点击下一步/上一步通过 hook 更新并持久化。
- localStorage 读写统一 try/catch，异常时退回内存状态，不能影响页面可用性。

### 3.2 选择理由

- 方案 B 把问题限制在 onboarding 边界内，符合本 worker 的职责范围。
- 状态从 overlay 内部转到 hook 后，测试可以直接验证真实用户路径。
- 旧 key 兼容能避免已经关闭过 onboarding 的用户被迁移后再次打扰。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | onboarding 持久化契约测试 | AFK | — | US-1, US-2, US-3, US-4, US-5 | Vitest 目标测试先红后绿 |
| S-2 | hook 状态收敛与旧 key 兼容 | AFK | S-1 | US-1, US-2, US-3, US-4, US-5 | Vitest + typecheck |
| S-3 | overlay 关闭与步骤回调对齐 | AFK | S-2 | US-2, US-3 | Vitest + 前端症状级验证 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Cards onboarding hook 统一持久化状态 | 管理自动展示、关闭、手动打开、步骤读写 |
| 代码（模块/接口级） | Cards onboarding overlay 改受控步骤 | 关闭路径统一持久化，步骤切换由 hook 处理 |
| 接口 | 无后端接口变更 | 仅前端组件内部 props 变化 |
| 配置 | 无配置变更 | 不动构建/部署配置 |
| 部署 | 无部署脚本变更 | 不启动或改动 docker 栈 |
| 文档 | 任务闭环文档 | 记录需求、现状、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无后端路径变更。
- 请求: 无。
- 响应: 无。
- 兼容性: 前端内部 props 变化仅影响 `CardsOnboardingOverlay` 调用点。

### 6.2 数据结构变更

- 保留旧 localStorage key: `ua-cards-onboarding-dismissed`。
- 新增 localStorage key: `ua-cards-onboarding-step`，保存非负整数 step index。
- 读取步骤时按当前 locale onboarding 步骤数量 clamp，避免越界。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 已有 `ua-cards-onboarding-dismissed=1` 继续生效。
- 前端兼容: SSR 下不访问 window；localStorage 异常降级。
- 数据兼容: 新增 key 只影响当前浏览器本地状态，不触碰服务端数据。
- 部署兼容: 无部署变更。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 用户关闭后想再看 onboarding | 自动不再显示 | Help overlay 保留手动启动入口 | 前端手动重开测试 |
| localStorage 中步骤值越界 | overlay 访问 undefined | clamp step index | 目标测试覆盖 |
| 组件 props 变化漏改调用点 | typecheck 报错或页面不渲染 | 只改唯一调用点并跑 typecheck | `tsc --noEmit` |

## 9. 回滚方案

### 9.1 回滚条件

- onboarding 无法展示或阻断 Cards 页面关键操作。
- 目标测试或 typecheck 出现无法接受的回归。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 清理新增 localStorage key 不需要服务端迁移；用户端残留 key 对旧代码无影响。
3. 重新运行目标测试与前端症状级验证。

### 9.3 回滚影响

- 回滚后会恢复 Esc/遮罩关闭不持久的问题。

## 10. 验证方案

### 10.1 构建验证

- 执行 web app TypeScript 检查。

### 10.2 测试验证

- 新增或更新 Cards onboarding 目标测试。
- 执行目标 Vitest 文件。

### 10.3 冒烟验证

- 本地或 live 可用时，用真实浏览器验证 Cards 页面关闭 onboarding 后刷新不再遮挡，并保留手动打开能力。

### 10.4 监控观察点

- 浏览器 console error。
- overlay DOM 是否在关闭后刷新仍消失。
- localStorage dismissed/step 状态是否按预期写入。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: onboarding hook、overlay、locale、目标测试与任务文档。
- 需补充事项: 改动完成后按实际命令回填 `04-verification.md` 与 `05-delivery.md`。
