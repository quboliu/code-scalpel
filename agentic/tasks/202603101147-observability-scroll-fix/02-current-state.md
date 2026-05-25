# 02 现状分析

## 文档信息

- Task ID: `202603101147-observability-scroll-fix`
- 需求标题: 修复可观测性中心页面无法滚动的问题
- 日期: 2026-03-10
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/observability/page.tsx`
- 外层布局: `web/app/src/app/(dashboard)/layout.tsx`
- 配置位置: 无

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/layout.tsx` | dashboard 固定视口布局 | 只分析，不改或最小改 |
| `web/app/src/app/(dashboard)/observability/page.tsx` | observability 页面主体 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户访问 /observability
  -> dashboard layout 提供固定视口壳层
  -> observability 页面请求 /observability/overview
  -> 页面渲染多个 section
```

### 2.2 关键调用说明

- `layout.tsx` 已将主区域设为 `overflow-hidden`。
- `observability/page.tsx` 只是普通纵向内容流，没有内部 `overflow-auto` 容器。

## 3. 当前实现机制

### 3.1 功能行为

- 页面数据能够正常加载。
- 页面包含多段 section，内容高度超过主容器可视高度。

### 3.2 关键逻辑

- dashboard 为了固定左侧菜单，引入了 `h-[100dvh]` 和主内容区 `overflow-hidden`。
- 由于 observability 页面未提供自己的滚动容器，多余内容被直接裁掉。

### 3.3 已有保护/约束

- 页面不依赖额外本地状态。
- 数据查询逻辑与滚动问题无关。

## 4. 已知问题

- observability 页面无法向下滚动。
- 派生指标、任务分布、Worker Pools 等内容不可见或不可完整查看。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- dashboard 固定布局
- observability 页面内容区

### 5.2 相关接口

- `GET /api/v1/observability/overview`

### 5.3 相关配置

- 无

### 5.4 相关表结构 / 存储结构

- 无

## 6. 上下游影响

### 6.1 上游依赖

- API 页面数据需正常返回

### 6.2 下游影响

- 修复后用户可实际使用 observability 页面

## 7. 现状结论

- 当前方案是否满足需求: 不满足
- 主要缺口: 固定视口布局下缺少 observability 页面独立滚动容器
- 后续设计重点: 最小改动建立页面内部纵向滚动，不破坏文件页和左侧菜单
