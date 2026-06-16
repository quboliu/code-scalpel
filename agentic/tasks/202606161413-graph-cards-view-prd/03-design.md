# 03 方案设计

## 文档信息

- Task ID: 202606161413-graph-cards-view-prd
- 需求标题: UA 风格 cards 图谱视图 PRD
- 日期: 2026-06-16
- 负责人: Codex

## 1. 设计目标

- 新增 `cards` Graph View Variant，并保持 `map` 为默认视图。
- 复用同一语义世界坐标、实体索引、RelationshipPath 和解释事实源。
- 允许 cards 使用自己的 View Projection，但不得改变关系布局语义。
- 首版默认常显 Package Island 与 File Card。
- Symbol 只通过 In-Card Reveal 在高 zoom 或选中文件时显现。
- File Card 保持轻量，Relationship Info Panel 承担深度阅读。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 新开 `/graph/cards` 路由并独立取数 | 实现入口简单 | 用户会误以为是另一套图谱，数据解释容易分叉 | 否 |
| B | `/graph?view=cards`，完全复用 MapLibre 屏幕坐标 | 语义一致 | 卡片容易重叠，UI 展示受地块形态限制 | 否 |
| C | `/graph?view=cards`，复用语义世界坐标 + cards View Projection | 语义一致且 UI 可读 | 需要新增确定性投影模块 | 是 |
| D | cards 自己重新做关系布局 | 卡片可能更好看 | 与 map 产生矛盾解释，Package Island 和指标分叉 | 否 |

## 3. 最终方案

### 3.1 方案说明

采用方案 C。`cards` 作为同一 graph 的视图变体，在同一路由下通过 `view=cards` 启用。它读取同一图谱事实源和语义世界坐标，再应用确定性的 View Projection 生成卡片布局。cards renderer 默认展示 Package Island 与 File Card；In-Card Reveal 控制 symbol 显现；Relationship Info Panel 负责深度阅读和 LLM 解说。

### 3.2 主要深模块

1. **Graph View Dispatcher**
   - 识别 `view=map|cards`。
   - 缺省仍为 `map`。
   - 保留 `engine=rf/g6` 为隐藏逃生口，不作为正式用户视图。

2. **Cards Graph Adapter**
   - 把图谱事实源转换为 cards 视图模型。
   - 输出 package islands、file cards、symbols、relationship indexes、metric badges 和 explain payload。
   - 负责 Loose File / Scope 归一化。

3. **Relationship Neighborhood & Package Island Module**
   - 根据关系证据和坐标近邻形成 Package Island。
   - 输出每个文件/包岛的主导关系解释。
   - 权重策略可配置、可版本化、可审计。

4. **Cards View Projection Module**
   - 输入语义世界坐标与 cards 视图模型。
   - 输出卡片屏幕投影、尺寸、避让、LOD 阈值和选中态展开布局。
   - 必须确定性、可复现，不改变关系语义。

5. **Cards Renderer**
   - 绘制 Package Island、File Card、In-Card Reveal、边/高亮和交互状态。
   - 保持 UI 风格接近 Understand-Anything，但不采用 drill-in。

6. **Relationship Info Panel Integration**
   - 点击 package/file/symbol 都读同一事实源。
   - package 显示包岛解释。
   - file 显示完整内容、symbols、关系路径。
   - symbol 显示详情、一跳路网和路径说明。

## 4. 实施切片

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | `view=cards` 路由壳与视图切换 | AFK | — | 1, 2, 15 | 访问缺省、`view=map`、`view=cards`，确认入口和回退行为 |
| S-2 | Cards Graph Adapter 初版 | AFK | S-1 | 3, 10, 11 | 使用 fixture 输入生成 package/file/symbol view model |
| S-3 | Package Island 与关系邻域解释 | AFK | S-2 | 4, 5, 10 | 单测覆盖多岛、近邻误并、关系紧密误拆 |
| S-4 | Cards View Projection | AFK | S-2 | 10, 14 | 同输入输出稳定，投影不改变实体/关系归属 |
| S-5 | Package Island + File Card 渲染 | AFK | S-3, S-4 | 3, 6 | Playwright 截图和 DOM 几何验证 |
| S-6 | In-Card Reveal | AFK | S-5 | 7, 8, 9 | 高 zoom/选中文件后 symbol 在同一卡片内部出现 |
| S-7 | Relationship Info Panel 统一联动 | AFK | S-5, S-6 | 5, 9, 12, 13 | 点击 package/file/symbol 后信息框显示对应事实 |
| S-8 | 性能、可访问性和前端冒烟门禁 | AFK | S-1..S-7 | 1..16 | 真实前端截图、console error、交互冒烟、节点量基准 |
| S-9 | UX 评审与视觉微调 | HITL | S-5..S-8 | 3, 6, 7 | 用户人工验收 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 前端路由 | Graph View Variant dispatcher | 正式支持 `view=map|cards` |
| 前端数据 | Cards Graph Adapter | 生成 cards view model |
| 领域逻辑 | Relationship Neighborhood / Package Island | 关系驱动分布和解释 |
| 前端布局 | Cards View Projection | 确定性 UI 投影 |
| 前端 UI | Cards Renderer | Package Island、File Card、In-Card Reveal |
| 信息框 | Relationship Info Panel | 包岛、文件、symbol 深度阅读 |
| 测试 | 单测/集成/Playwright | 确定性与症状级验证 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 首选复用现有 graph/map/analysis 接口。
- 若现有接口无法提供关系邻域证据、Package Island 归属或投影输入，应新增版本化 cards artifact 接口。
- 新接口必须绑定分析版本和布局版本，避免刷新抖动。

### 6.2 数据结构变更

- 可能需要新增 cards view model：
  - package islands
  - file cards
  - relationship neighborhood evidence
  - card projection
  - reveal thresholds
  - explain payload

### 6.3 配置变更

- 关系邻域权重策略应配置化或版本化。
- View Projection 参数应版本化。

## 7. 兼容性影响

- `view=map` 和缺省行为必须保持现状。
- `engine=rf/g6` 作为隐藏逃生口暂不移除。
- cards 内部不得复用顶层 `view` 表达 package/layer/domain；使用 `group`、`mode` 或更具体参数。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| cards 变成第二套关系布局 | 用户理解冲突 | 只允许 View Projection，不允许重算关系语义 | map/cards 关系解释对账 |
| 卡片信息密度过高 | UI 不可读 | 默认只显示轻量字段，symbol 通过 In-Card Reveal | 截图和 DOM 几何 |
| 投影抖动 | 分享/刷新不稳定 | 投影参数版本化，输出确定性 | snapshot / fixture |
| 包岛误判 | 内聚性解释错误 | 坐标近邻 + 关系证据双条件 | 包岛单测 |
| 前端性能不足 | 大图卡顿 | LOD、虚拟化、可见区域渲染 | FPS、节点量基准 |

## 9. 回滚方案

### 9.1 回滚条件

- `view=cards` 出现严重性能或渲染错误。
- `view=map` 被影响。
- cards 输出和 map 的关系解释不一致。

### 9.2 回滚步骤

1. 隐藏或关闭 `view=cards` 入口。
2. 保留 `view=map` 默认行为。
3. 如新增后端接口，可保持只读但不被前端调用。

### 9.3 回滚影响

- 不影响现有 MapLibre 图谱主视图。
- 不影响已有 graph 数据与分析结果。

## 10. 验证方案

### 10.1 构建验证

- 前端 typecheck / lint / build。
- 后端相关单测，如新增接口或 artifact。

### 10.2 测试验证

- Relationship Neighborhood 和 Package Island 单测。
- Cards View Projection 确定性单测。
- Cards Graph Adapter fixture 测试。
- Info Panel 行为测试。

### 10.3 冒烟验证

- 用真实部署访问 `/codesets/[id]/graph?view=cards`。
- 截图验证 package island、file card、In-Card Reveal。
- 收集 console error。
- 量 DOM 几何，确认文字不溢出、卡片不严重重叠。

## 11. 设计结论

- 可实施。
- 建议先开 feature 分支实现 S-1 到 S-5 的可演示原型，再补 S-6 到 S-8。
- 不建议直接在 main 上改业务代码。
