# 02 现状分析

## 文档信息

- Task ID: 202606211352-tack-hf-subpages
- 需求标题: Tack 子页 HF 化展示层重构
- 日期: 2026-06-21
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/tack/layout.tsx` 提供 Tack 父级标题与 tabs。
- 关键服务: `web/app/src/lib/api.ts` 中的 `api.agent`、`api.hooks`、`api.observability`。
- 关键页面: 六个 `web/app/src/app/(dashboard)/tack/*/page.tsx`。
- 配置位置: 无本次相关配置。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `docs/hf-design-system.md` | HF 化契约 | 否 |
| `web/app/src/app/(dashboard)/codesets/page.tsx` | golden list composition | 否 |
| `web/app/src/app/(dashboard)/tack/page.tsx` | Tack hub golden reference | 否 |
| `web/app/src/app/(dashboard)/skills/page.tsx` | golden skills list reference | 否 |
| `web/app/src/components/hf/*` | 共享 HF 组件 | 原则上否；如需扩展需兼容 |
| `web/app/src/app/(dashboard)/tack/tools/page.tsx` | 工具目录子页 | 是 |
| `web/app/src/app/(dashboard)/tack/skills/page.tsx` | 自主式技能子页 | 是 |
| `web/app/src/app/(dashboard)/tack/workflows/page.tsx` | 流程式技能/工作流子页 | 是 |
| `web/app/src/app/(dashboard)/tack/memory/page.tsx` | 记忆中心子页 | 是 |
| `web/app/src/app/(dashboard)/tack/hooks/page.tsx` | Hook 管理子页 | 是 |
| `web/app/src/app/(dashboard)/tack/llm/page.tsx` | LLM 配置子页 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户进入 /tack/*
  -> TackLayout 渲染父级标题与 tabs
  -> 子页 useQuery 拉取 API client 数据
  -> 子页本地 state 执行搜索/过滤/展开/编辑状态
  -> mutation 操作调用 API 并 invalidate query
  -> toast 展示成功/失败
```

### 2.2 关键调用说明

- Tools: `api.agent.listTools()` 读取工具 metadata，`api.observability.getAgent()` 读取工具调用统计。
- Skills: `api.agent.listSkills()` 读取技能后筛出 `execution_mode === 'freeform'`。
- Workflows: `api.agent.listSkills()` 读取技能后筛出 `execution_mode === 'strategy'`。
- Memory: `api.agent.listAllMemories({ limit: 300 })` 读取记忆；`promoteMemory` 与 `deleteAnyMemory` 修改。
- Hooks: `api.hooks.list()` 读取；`api.hooks.update()` 切换启停。
- LLM: `api.agent.getConfig()`、`getToolRoutes()` 读取；`updateFlag`、`updateProviderBindings`、`updateToolRoutes` 修改。

## 3. 当前实现机制

### 3.1 功能行为

- Tools: 搜索、category 过滤、观测统计、read-only/concurrent badge、参数展开。
- Skills: namespace 过滤、freeform 筛选、展开工具集和 prompt。
- Workflows: namespace 过滤、strategy 筛选、展开步骤和汇总 prompt。
- Memory: 统计、搜索、scope/kind/source 过滤、升格、删除。
- Hooks: 统计、搜索、启用/停用。
- LLM: provider 列表、component bindings 编辑、tool routes 编辑、legacy provider 配置展示、agent execution 展示、feature flags 切换、env note。

### 3.2 关键逻辑

- 大部分过滤在前端 `useMemo` 或直接数组 filter 完成。
- 展开状态用 `Set<string>` 保存。
- mutation 成功后 invalidate 对应 queryKey。
- 部分文案已使用 `t()`，部分硬编码中文。

### 3.3 已有保护/约束

- mutation pending 时禁用相关按钮。
- JSON parse 失败回退空数组，避免页面崩溃。
- LLM config 加载中和无数据返回已有保护。

## 4. 已知问题

- UI 仍大量使用旧 `Card`、`Badge`、`Input`，与 HF golden 页面不一致。
- `skills`、`workflows`、`memory`、`hooks` 有中文硬编码，英文 locale 下会漏翻译。
- 多处 amber/yellow 颜色作为主要视觉强调，不符合去金。
- 子页缺少统一 `PageHeader`、`FilterRail`、`AssetGrid/AssetCard` 架构。
- Tools 页面消费详细 `AgentToolMeta`，但 API client 返回类型声明仍是旧 `ToolInfo[]`；这是既有类型偏差，本次不扩大修改。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `@/components/hf/PageHeader`
- `@/components/hf/FilterRail`
- `@/components/hf/AssetCard`
- `@/components/hf/AssetGrid`
- `@/components/hf/Tag`
- `@/components/hf/EmptyState`
- `@/components/hf/CardSkeleton`

### 5.2 相关接口

- 见第 2 节，不新增接口。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- 依赖 API 返回字段保持既有形状。
- 依赖 `hf/` 组件现有 props 能覆盖紧凑卡片和空态。

### 6.2 下游影响

- 页面 URL、queryKey、mutation 行为保持不变。
- Reviewer 后续 build/deploy/screenshot 将验证最终视觉与 console。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，视觉与 i18n 有缺口。
- 主要缺口: 共享 HF 组件复用不足、过滤布局不统一、gold/amber 视觉残留、英文文案覆盖不足。
- 后续设计重点: 只换展示骨架，保留原业务逻辑和操作入口。
