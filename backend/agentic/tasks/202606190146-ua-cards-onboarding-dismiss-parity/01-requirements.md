# 01 需求分析

## 文档信息

- Task ID: 202606190146-ua-cards-onboarding-dismiss-parity
- 需求标题: 对齐 Cards 视图 onboarding / guided overlay 的 UA 关闭持久化行为
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: 用户并行 worker 指派

## 1. 需求背景

### 1.1 业务背景

Cards 是同一 graph 的 UA 风格卡片视图变体，首次进入时需要保留引导能力，让新用户知道如何阅读图谱视图变体、卡片内显现与关系面板。

### 1.2 触发原因

live 验证截图显示 onboarding / guided overlay 会持续遮住 Cards 页面。用户关闭后不应在真实使用中反复遮挡页面。

### 1.3 当前痛点

- overlay 是模态遮罩，反复出现会阻断 Cards 页面阅读与操作。
- “不再显示”与完成流程已有持久化意图，但关闭、遮罩点击、Esc、下一步进度等 UA 行为不够稳定。
- 需要保留用户从帮助入口再次主动打开引导的能力，不能简单永久删除 onboarding。

## 2. 目标与非目标

### 2.1 目标

- 真实用户关闭 Cards onboarding 后，刷新或重进 Cards 页面不再被自动遮挡。
- “不再显示”、完成、关闭、Esc、遮罩点击等关闭路径都稳定写入持久状态。
- 下一步进度稳定持久，重新打开时可从上次步骤继续。
- 保留首次引导：没有关闭记录的新用户首次进入仍自动看到 onboarding。
- 只改 onboarding 相关文件，尽量不触碰 CardsGraphView / CardsSidebar。

### 2.2 非目标

- 不重做 Cards 整体布局、侧边栏、图谱投影或主画布交互。
- 不修改后端接口、数据库结构、鉴权或部署配置。
- 不改变帮助面板、导出菜单、tour 高亮等非 onboarding 持久化行为。

## 3. 用户故事（User Stories）

1. 作为首次进入 Cards 视图的用户，我希望看到一次 onboarding，以便快速理解页面阅读方式。
2. 作为已关闭 onboarding 的用户，我希望刷新或再次进入 Cards 页面时不再被遮罩挡住，以便继续工作。
3. 作为正在阅读 onboarding 的用户，我希望点“下一步”后的进度可保留，以便中断后能从上次位置继续。
4. 作为需要复习引导的用户，我希望仍能从帮助入口手动打开 onboarding，以便主动查看说明。
5. 作为使用受限浏览器环境的用户，我希望 localStorage 异常时页面不要崩溃，以便 Cards 主页面仍可用。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 点击“不再显示”、完成、下一步、上一步、Esc、遮罩区域、帮助入口启动引导。
- 系统输入: 浏览器 localStorage 中的 Cards onboarding 状态。
- 依赖输入: Cards locale 文案与现有 dashboard overlay 插槽。

### 4.2 输出

- 页面输出: onboarding 自动展示、隐藏、手动展示与步骤恢复行为。
- 数据输出: localStorage 中的 dismissed 与 step 状态。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- Cards onboarding hook。
- Cards onboarding overlay 组件。
- Cards locale 文案（关闭按钮文案）。
- Cards onboarding 相关前端测试。

### 5.2 涉及接口

- 无后端接口变更。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 浏览器 localStorage，仅限 Cards onboarding 状态。

### 5.5 涉及部署/运维

- 无部署脚本或生产配置变更。

## 6. 约束条件

- 技术约束: React/Next 前端，SSR 场景不得直接依赖 window。
- 时间约束: 本 worker 只负责 onboarding 相关垂直切片。
- 兼容性约束: 已写入的 `ua-cards-onboarding-dismissed=1` 需要继续生效。
- 安全/权限约束: 不新增用户凭证处理，不记录敏感信息。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 关闭路径全部持久化后，用户误关导致看不到首次引导 | 新用户可能错过说明 | 中 | 保留帮助入口手动打开 onboarding |
| localStorage 异常 | hook 抛错导致页面不可用 | 低 | 读写统一 try/catch，失败时降级为内存状态 |
| 步骤索引越界 | 文案步骤数量变化后恢复错误 | 低 | 读取时 clamp 到有效范围 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 首次引导保留 | localStorage 无关闭记录时，Cards onboarding 自动展示 | US-1 |
| AC-2 | 关闭持久 | 关闭、Esc、遮罩点击、完成或“不再显示”后，重新挂载不自动展示 | US-2 |
| AC-3 | 步骤持久 | 点击下一步后关闭并重新手动打开，恢复到已保存步骤 | US-3 |
| AC-4 | 手动重开 | 已关闭自动引导后，帮助入口或 hook 的 `openOnboarding` 仍可打开 overlay | US-4 |
| AC-5 | 异常降级 | localStorage 读写异常时不抛错，页面仍可隐藏/显示 overlay | US-5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无阻塞，按最小 onboarding 文件边界实现。
- 是否存在阻塞: 否。
