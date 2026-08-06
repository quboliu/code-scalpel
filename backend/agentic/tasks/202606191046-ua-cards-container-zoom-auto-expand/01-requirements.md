# 01 需求分析

## 文档信息

- Task ID: 202606191046-ua-cards-container-zoom-auto-expand
- 需求标题: Cards container 缩放自动展开
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 全量对标持续迭代

## 1. 需求背景

UA container 规格要求 layer detail 中，当用户缩放到更近视角时，视口内 container 自动展开；缩回较远时，只收起由 zoom 自动展开的 container，避免反复抖动。我们当前 Cards 只支持点击展开 container 和 package detail 文件 zoom 展开，layer container 缺少 zoom auto-expand。

## 2. 目标与非目标

### 2.1 目标

- layer overview 下，当 viewport zoom > 1.0 时，自动展开当前视口内的 collapsed container。
- viewport zoom < 0.6 时，只收起由 zoom 自动展开的 container。
- 手动展开的 container 不被自动收起。
- 用户在高 zoom 下手动收起的 container，不被同一段高 zoom 立即重新展开。

### 2.2 非目标

- 不改 container derivation 算法。
- 不改 package detail 文件 zoom 展开逻辑。
- 不改后端接口。

## 3. 用户故事

1. 作为使用者，我希望在 layer package 图里放大到容器附近时，容器能自然展开，减少点击步骤。
2. 作为使用者，我希望手动展开的容器不会因为缩小而被系统误收起。
3. 作为维护者，我希望 zoom auto-expand 是可测试的 viewport 几何逻辑，而不是散落在组件中的魔法判断。

## 4. 输入与输出

- 输入: React Flow viewport、画布尺寸、container node 几何、当前 expanded set、自动展开记录。
- 输出: 更新后的 expanded container set。

## 5. 影响范围

- `CardsGraphCanvas`
- `CardsGraphView`
- 新增 viewport/container helper 与测试

## 6. 约束条件

- 只在 structural layer overview 生效，即 `activeLayerId && !activePackageId`。
- 不影响 map/domain/knowledge view。
- 不影响已有 package detail 文件 zoom 展开。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 自动展开太多 container | 图面突然变大 | 中 | 只展开视口内 container |
| 自动收起误伤手动展开 | 用户控制感变差 | 中 | 区分 auto-expanded 和 manual-expanded |
| zoom 高频触发性能抖动 | 缩放卡顿 | 中 | debounce 处理 viewport move |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | zoom in 自动展开 | zoom > 1.0 后视口内 collapsed container 进入 expanded set | US-1 |
| AC-2 | hysteresis 收起 | zoom < 0.6 只收起 auto-expanded container | US-2 |
| AC-3 | 手动控制保留 | 手动展开不被 auto-collapse；手动收起不被同一高 zoom 立即重开 | US-2 |
| AC-4 | 回归通过 | 单测、构建、3000 冒烟通过 | US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
