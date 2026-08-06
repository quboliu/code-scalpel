# 03 方案设计

## 文档信息

- Task ID: 202606211237-hf-codesets-foundation
- 需求标题: HF 化 codesets 金标准基础组件与页面重构
- 日期: 2026-06-21
- 负责人: Codex

## 1. 设计目标

- 用共享 `hf/` 组件沉淀 HF 列表页视觉语言。
- `/codesets` 只做展示层重构，数据流、筛选状态和业务行为保持不变。
- 组件 API 保持通用：接收标题、描述、标签、元数据、链接、图标等 props，不内置 codeset 请求或项目字段。
- 使用现有 Tailwind token、`cn`、`langColor`、`tagColor`、lucide icons，不引入依赖。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只在 `/codesets` 内重写样式，不抽组件 | 变更少 | 不能形成金标准，后续页面会继续复制局部代码 | 否 |
| B | 新建 `hf/` 共享组件并让 `/codesets` 使用 | 可复用、符合设计契约、便于后续页面迁移 | 需要更谨慎设计 props，改动文件更多 | 是 |
| C | 引入完整 HF clone 组件/样式 | 视觉最接近参考 | 会污染当前业务和设计 token，风险高 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新建 `PageHeader`：统一标题、计数、描述和右侧主操作 slot。主操作容器采用黑色 `bg-primary` 的按钮视觉。
- 新建 `FilterRail`：用 section/item props 表达 faceted rail，支持 leading dot/icon、label、count、selected、onToggle、清除动作和 active count。
- 新建 `AssetCard`：单一资产卡片，支持类型图标/标签、更新时间、标题链接、描述、语言/引擎/分类 tag、footer 元数据。卡片不持有业务请求。
- 新建 `AssetGrid`：统一 `grid gap-3 sm:grid-cols-2 lg:grid-cols-3`。
- 新建 `Tag`：实现 `language`、`engine`、`category`、`neutral` 变体；语言色调用 `langColor`，分类色调用 `tagColor`。
- 新建 `EmptyState` 与 `CardSkeleton`：统一空态和卡片骨架。
- `/codesets` 保留原 `useQuery/useMemo/useState/useEffect` 等逻辑，用新组件替换内部 `FacetGroup/FacetItem/CodesetCard` 等展示实现。列表视图保留为页面本地行组件，因为本次要求的通用组件重点是 `AssetCard` 网格金标准。

### 3.2 选择理由

- 满足 `docs/hf-design-system.md` 对页面骨架和 AssetCard anatomy 的要求。
- 保持业务逻辑不动，降低功能回归风险。
- 新组件足够通用，可支撑 codeset/diagram/doc/skill 后续迁移。
- 不需要修改全局样式或安装依赖，符合本轮硬约束。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 创建 `hf/` 基础组件 | AFK | — | US-5 | 静态检查组件类型、props 和 Tailwind 类 |
| S-2 | 重构 `/codesets` 页骨架与工具区 | AFK | S-1 | US-1, US-3, US-4 | 对照原页面确认页头、新建、搜索、排序、视图切换仍存在 |
| S-3 | 接入 `FilterRail`、`AssetCard`、`AssetGrid`、空态和骨架 | AFK | S-1, S-2 | US-1, US-2, US-3, US-4 | 对照原页面确认三类筛选、chip、grid/list、链接、空态和错误态仍存在 |
| S-4 | 文档与约束核对 | AFK | S-1, S-2, S-3 | 全部 | 更新验证/交付/命令记录，确认未运行被禁止命令 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 新增 HF 展示组件 | 组件只接收 props，无业务请求 |
| 代码（页面级） | `/codesets` 展示层重构 | 保留原数据流和交互状态 |
| 接口 | 无 | 继续使用 `api.projects.list()` |
| 配置 | 无 | 不改 Tailwind/globals |
| 部署 | 无 | 不运行 live stack 或 Docker |
| 文档 | 新增任务文档 | 按仓库流程记录分析、设计、验证、交付和命令 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 完全保持。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 保持 `/codesets` 页面 URL、卡片链接和新建入口不变。
- 前端兼容: 保持现有 client component、React Query 和 localStorage 行为。
- 数据兼容: 不改 Project 类型和 API 返回。
- 部署兼容: 不改构建配置和部署脚本。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| props 设计过窄 | 后续页面复用困难 | AssetCard/FilterRail 使用通用字段而非 Project 类型 | 后续页面迁移时的额外 adapter 代码量 |
| 重构遗漏行为 | 用户功能退化 | 保留原状态变量、memo 和 handler；逐项映射 UI | reviewer typecheck 和 live screenshot |
| 无本地构建验证 | 类型或 Tailwind 类错误延后发现 | 手工静态检查，避免复杂动态类 | human reviewer build/typecheck 输出 |

## 9. 回滚方案

### 9.1 回滚条件

- `/codesets` 页面 typecheck/build 失败且短时间无法修复。
- live screenshot 显示核心布局或交互严重退化。
- 筛选、搜索、排序、视图切换或链接出现功能缺失。

### 9.2 回滚步骤

1. Revert 本任务新增的 `web/app/src/components/hf/` 组件和 `/codesets` 页面改动。
2. 保留或删除任务文档按 reviewer 决策处理。
3. 重新运行 typecheck/build/live screenshot 验证原页面恢复。

### 9.3 回滚影响

- 回滚后不会影响 API 或数据。
- 回滚会丢失本次 HF 组件基础，后续页面迁移需要重新实施。

## 10. 验证方案

### 10.1 构建验证

- 本轮按用户硬约束不运行 build。
- 交给 human reviewer 在主 repo 安装依赖环境中执行。

### 10.2 测试验证

- 本轮不运行自动测试，因为工作树无 node_modules 且用户禁止安装。
- 静态对照原页面功能清单作为替代验证。

### 10.3 冒烟验证

- 本轮不运行 live stack 或 screenshot。
- 交给 human reviewer 部署后做中英文、登录态、console error 和截图验证。

### 10.4 监控观察点

- `/codesets` 页面是否有 console error。
- `api.projects.list()` 是否仍仅调用一次并正常渲染。
- 筛选、搜索、排序、grid/list 切换和 localStorage 是否正常。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 新增 `hf/` 组件并重构 `/codesets` 展示层；不碰其他页面、全局样式、配置、API 或后端。
- 需补充事项: 实施后更新 `04-verification.md`、`05-delivery.md` 和 `commands.md`。
