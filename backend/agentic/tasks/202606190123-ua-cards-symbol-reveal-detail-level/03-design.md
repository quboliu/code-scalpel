# 03 方案设计

## 文档信息

- Task ID: 202606190123-ua-cards-symbol-reveal-detail-level
- 需求标题: UA Cards 符号 reveal 自动提升详情层级
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- rendered symbol 被显式 reveal 时，右侧详情稳定显示 symbol。
- 保留当前防 stale selection 的可见节点保护。
- 将“symbol reveal 需要 symbol detail level”定义成可测试的语义规则。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 删除 `visibleNodeIds` 清空 selection 保护 | 最快解决右侧概览回退 | 会留下大量 stale/hidden selection 风险 | 否 |
| B | 在 symbol reveal 入口自动 `applyDetailLevel('symbol')` | 保留保护，符合用户意图，范围清楚 | 会在明确进入 symbol 时改变 detail level | 是 |
| C | 只让 InfoPanel 忽略 visibleNodeIds 显示隐藏 symbol | 右侧可显示 | 画布仍看不到目标节点，UA reveal 语义不完整 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 detail level 工具模块中新增规则函数：只有 `selection.kind === 'symbol'` 时需要提升到 symbol detail level。
- 在 `CardsGraphView` 内新增统一 reveal wrapper：
  - reveal node 时查 `model.nodeToSelection`。
  - reveal search result 时直接使用 `result.selection`。
  - 如果目标 selection 是 symbol，则先调用 `applyDetailLevel('symbol')`，再执行原 reveal。
- 将 Sidebar、Search、DomainGraphCanvas 等 programmatic reveal 入口改为使用 wrapper。
- 不修改 `CardsSearchBar` 的内部键盘/鼠标逻辑。

### 3.2 选择理由

- 用户显式进入 symbol，本质上就是请求更细粒度详情，因此自动提升 detail level 符合交互预期。
- 保留清空保护能继续避免 filter/上下文变化造成的 stale selection。
- 集中 wrapper 可以覆盖搜索、侧栏、关系列表、文件列表等入口，避免局部补丁。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 symbol reveal detail level 规则 | AFK | - | US-3 | 单测 |
| S-2 | CardsGraphView programmatic reveal 统一 wrapper | AFK | S-1 | US-1, US-2 | 组件/目标测试 |
| S-3 | 真实页面搜索 rendered symbol 冒烟 | AFK | S-2 | US-1 | frontend-verify |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | detail level 规则函数 | 判断 reveal 是否需要 symbol detail level |
| 代码（模块/接口级） | GraphView reveal wrapper | 搜索和侧栏入口统一使用 |
| 接口 | 无 | 不修改 API |
| 配置 | 无 | 不修改运行配置 |
| 部署 | frontend 重建 | 部署到 3000 |
| 文档 | 任务文档 | 记录现状、设计、验证 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 无影响。

### 6.2 数据结构变更

- 不改 Cards 数据模型。
- 新增前端内部 helper 函数。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是。
- 前端兼容: 默认 file detail level 不变；只有显式 reveal symbol 时提升。
- 数据兼容: 是。
- 部署兼容: 是。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| symbol level 自动显示节点过多 | 局部渲染压力 | 只在显式 symbol reveal 时触发 | live 页面响应和 console |
| 聚合 symbol 行为混淆 | 用户仍看到文件 | 聚合候选 selection 仍是 file，不触发 symbol 提升 | 搜索候选文案 |
| wrapper 漏掉入口 | 部分入口仍回概览 | 替换 GraphView 内传给 Sidebar/Search/Domain 的 onReveal | 目标测试和 live 冒烟 |

## 9. 回滚方案

### 9.1 回滚条件

- 搜索点击无法 reveal 节点。
- detail level toggle 状态异常。
- Cards 页面加载失败。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 重建 frontend。
3. 部署 3000 并冒烟。

### 9.3 回滚影响

- 回滚后恢复当前问题：symbol reveal 可能回到概览。

## 10. 验证方案

### 10.1 构建验证

- `npm run build`。

### 10.2 测试验证

- `ua-cards-detail-level.test.tsx`。
- 相关 CardsGraphView / search 目标测试，如现有结构允许则补组件测试。
- `npm run lint`、`npx tsc --noEmit`。

### 10.3 冒烟验证

- 3000 live 打开 Cards。
- 搜索 `client`，点击不带“聚合”的 rendered symbol。
- 验证右侧 InfoPanel 出现 symbol identity，badge 使用 symbol kind，detail level 为 symbol，console error 为 0。

### 10.4 监控观察点

- console error。
- 右侧 InfoPanel 是否回到概览。
- `ua-cards-detail-level-symbol` 是否激活。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 前端 Cards reveal/detail level 联动。
- 需补充事项: 无。
