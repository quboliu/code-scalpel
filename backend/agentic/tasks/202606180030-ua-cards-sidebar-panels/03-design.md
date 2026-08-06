# 03 方案设计

## 文档信息

- Task ID: 202606180030-ua-cards-sidebar-panels
- 需求标题: Cards 视图侧栏面板模块化与 Info/Files tabs
- 日期: 2026-06-18
- 负责人: Codex

## 1. 设计目标

- 右侧栏对齐 UA 的 `Info / Files` tab 结构。
- `CardsGraphView` 不再直接管理 aside 内部布局。
- 信息面板代码拆分，为 Relationship Info Panel 做准备。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只在 `CardsGraphView` 内加 tabs | 改动少 | 继续堆主组件，违背前两轮重构方向 | 否 |
| B | 新增 `CardsSidebar` 并拆分面板文件 | 结构接近 UA，可持续扩展 | 改动文件较多 | 是 |
| C | 直接照搬 UA NodeInfo | 风格接近 | 数据模型不一致，容易引入第二套语义 | 否 |

## 3. 最终方案

- 新增 `CardsSidebar`，承载 `<aside>`、tabs 和面板切换。
- 新增 panels 子目录：
  - `CardsPanelPrimitives`: `PanelTitle`、`SectionTitle`、`MetricGrid`
  - `CardsProjectOverviewPanel`
  - `CardsSelectionInfoPanel`
  - `CardsFilesPanel`
- `CardsInfoPanels.tsx` 保留为 re-export 兼容层，避免调用方一次性大改。
- 点击 Files tab 中的文件后调用 `onReveal(file.nodeId)`，并把 tab 切回 Info，展示定位后的文件详情。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 拆分信息面板文件 | AFK | — | 3 | TypeScript 构建 |
| S-2 | 新增 CardsSidebar 与 Info/Files tabs | AFK | S-1 | 1,2 | 浏览器点击验证 |
| S-3 | 部署与闭环验证 | AFK | S-2 | 1,2 | 3000 live 冒烟 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `CardsSidebar` | 新增侧栏壳和 tabs |
| 代码 | panels 子模块 | 拆分项目概览、详情、文件列表和共享小组件 |
| 接口 | 无 | 不改后端接口 |
| 配置 | 无 | 不改配置 |
| 部署 | frontend | 重建并部署 3000 |

## 6. 接口 / 数据结构 / 配置变更

- 接口变更: 无。
- 数据结构变更: 无。
- 配置变更: 无。

## 7. 兼容性影响

- Cards 页面 URL 不变。
- 现有 InfoPanel 行为保持。
- FilesPanel 从未挂载变为可见功能。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 文件移动导致 import 错误 | 构建失败 | Next build | 构建日志 |
| tab 状态影响选中详情 | 用户看不到当前选中 | 文件点击后自动切回 Info | 浏览器 DOM |
| 滚动区域异常 | 侧栏难用 | 复用 `.panelBody` 和 `.projectOverview` | 截图 |

## 9. 回滚方案

1. 回滚本任务提交。
2. 重新构建 frontend。
3. 重启 3000 frontend 容器。

## 10. 验证方案

- `git diff --check`
- `npm run test -- ua-cards-model geojson-api`
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend 构建与重启
- Puppeteer 真实页面验证 Info/Files tab、文件定位、代码查看、Map 切换

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: Cards 右侧侧栏和信息面板模块。
- 需补充事项: 无。
