# 03 方案设计

## 文档信息

- Task ID: `202606181115-ua-cards-export-menu-parity`
- 需求标题: Cards ExportMenu 对齐 UA 当前图导出语义
- 日期: 2026-06-18
- 负责人: Codex

## 1. 设计目标

- 让“当前图”导出严格等于用户当前可见画布。
- 将可见图过滤做成 payload 层纯函数，便于测试和复用。
- 保留现有导出菜单扩展项，不降低本项目能力。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在每个按钮 handler 中手动过滤 nodes/edges | 改动直接 | 重复逻辑，容易漏一个导出项 | 否 |
| B | 在 `cardsExportPayloads` 内统一过滤可见图 | 测试容易，语义集中 | 需要调整工具类型 | 是 |
| C | 让 GraphView 传入已经过滤后的 nodes/edges | 可见语义最外置 | 会扩大组件 prop 面，和 ReactFlow 实例导出不一致 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 export payload 工具里新增可见图归一化逻辑：
  - 可见节点：`hidden !== true`。
  - 可见边：`hidden !== true`，且 source/target 都在可见节点集合中。
- `buildCardsCurrentGraphExport` 使用可见节点/边构建 JSON。
- `buildCardsCleanSvg` 使用同一套可见节点/边构建 SVG；无可见节点返回 `null`。
- `CardsExportMenu` 的 PNG/SVG/当前视图 JSON 复用 payload 层语义。
- Overview JSON 与 CSV 继续保持全量 model 语义。

### 3.2 选择理由

- UA 的 ExportMenu 语义核心是“当前图”，不是后端全量图。
- 统一放在 payload 层能被单元测试固定，后续按钮或导出格式复用即可。
- 不改 URL、后端和整体组件结构，风险低。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 可见图 payload 过滤 | AFK | — | 1, 2, 3 | 单元测试 |
| S-2 | ExportMenu 错误态与当前图导出接入 | AFK | S-1 | 1, 2 | 单元/构建 |
| S-3 | 3000 真实导出冒烟 | AFK | S-1, S-2 | 1, 2 | Puppeteer 下载和 console 断言 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Export payload 工具 | 统一过滤 visible nodes/edges |
| 代码（模块/接口级） | CardsExportMenu | 当前视图 JSON 空图错误态 |
| 测试 | Export payload 测试 | 覆盖 hidden node/edge 和端点不可见边 |
| 部署 | 前端部署 | 重建 3000 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无后端接口变更。

### 6.2 数据结构变更

- 无持久化结构变更。
- 前端导出的 current graph JSON 内容会更准确地排除 hidden 节点/边。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 导出文件结构不变。
- 前端兼容: 只减少 current graph export 中不该出现的 hidden 项。
- 数据兼容: overview/CSV 全量导出保持不变。
- 部署兼容: 仅需前端重建。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| ReactFlow hidden 字段类型不在 Pick 中 | 类型错误 | 调整 exportable 类型包含 `hidden` | `tsc` |
| 下载冒烟受浏览器权限影响 | 验证不稳定 | 验证 DOM、console 和下载事件，必要时只触发 JSON | Puppeteer 输出 |
| SVG 过滤导致空图 | 用户困惑 | 保留 `noGraphData` alert | 冒烟 |

## 9. 回滚方案

### 9.1 回滚条件

- Cards 页面无法打开。
- ExportMenu 无法打开。
- JSON/SVG/PNG 导出全部不可用。

### 9.2 回滚步骤

1. 回滚本任务提交。
2. 重建并部署 frontend。
3. 重新跑 Cards 冒烟。

### 9.3 回滚影响

- 回到旧的导出行为，可能再次包含 hidden 节点/边。

## 10. 验证方案

### 10.1 构建验证

- `npm run build`

### 10.2 测试验证

- `npm run test -- src/__tests__/codesets/ua-cards-export-menu.test.ts`
- `npx tsc --noEmit`

### 10.3 冒烟验证

- 3000 打开 Cards 页面。
- 打开导出菜单。
- 触发当前视图 JSON 下载路径。
- 检查无 console error。

### 10.4 监控观察点

- 浏览器 console error。
- 下载事件是否触发。
- 导出菜单是否能正常关闭。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: Cards 前端导出语义。
- 需补充事项: 无。
