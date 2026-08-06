# 03 方案设计

## 文档信息

- Task ID: 202606180056-ua-cards-export-menu
- 需求标题: Cards 视图导出菜单
- 日期: 2026-06-18
- 负责人: Codex

## 1. 设计目标

- 把导出能力从单按钮升级为可扩展菜单。
- 导出逻辑组件化，避免继续塞进 `CardsGraphView`。
- CSV/JSON 都复用同一份 Cards model。
- 交互保持 Header 内的轻量弹层风格。

## 2. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 `CardsGraphView` 中继续加多个按钮 | 改动少 | 主组件继续膨胀，Header 更拥挤 | 否 |
| B | 新增 `CardsExportMenu` 组件 | 边界清晰，可继续扩展 PNG/SVG | 需要新增组件和 locale | 是 |
| C | 新增后端导出 API | 可处理大文件 | 本轮过重，且 Cards model 已在前端 | 否 |

## 3. 最终方案

- 新增 `CardsExportMenu`：
  - 管理打开/关闭状态。
  - 外点击和 Escape 关闭。
  - 点击导出项后生成 Blob 下载。
- 新增导出工具函数：
  - `downloadBlob`
  - `csvEscape`
  - `modelOverviewPayload`
  - `modelNodesCsv`
  - `modelEdgesCsv`
- `CardsHeader` 直接接收 `model` 和 `locale`，渲染 `CardsExportMenu`，删除 `onExport` prop。
- `CardsGraphView` 删除内联 `exportGraph`。

## 4. 导出格式

### Overview JSON

包含：

- stats
- layer summary
- package summary

### Nodes CSV

列：

- `kind`
- `id`
- `nodeId`
- `label`
- `packageId`
- `fileId`
- `symbolKind`
- `loc`
- `degree`

### Edges CSV

列：

- `id`
- `sourceNodeId`
- `targetNodeId`
- `sourceEntity`
- `targetEntity`
- `relType`
- `scope`
- `aggregated`

## 5. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增导出菜单和工具函数 | AFK | — | 1,2 | TypeScript 构建 |
| S-2 | 接入 Header 并删除旧导出 | AFK | S-1 | 1 | 浏览器点击菜单 |
| S-3 | locale/CSS/验证 | AFK | S-2 | 3 | Puppeteer 下载验证 |

## 6. 变更点

| 类型 | 文件 | 说明 |
| --- | --- | --- |
| 代码 | `CardsExportMenu.tsx` | 新导出菜单 |
| 代码 | `CardsHeader.tsx` | 使用菜单替代单按钮 |
| 代码 | `CardsGraphView.tsx` | 删除内联导出逻辑 |
| 文案 | `locales.ts` | 增加导出菜单文案 |
| 样式 | `cards.module.css` | 增加菜单样式 |

## 7. 兼容与回滚

- 不改 URL、后端接口和数据结构。
- 回滚本任务提交并重新部署 frontend 即可恢复旧按钮。

## 8. 验证方案

- `git diff --check`
- `npm run test -- ua-cards-model geojson-api`
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend build/up
- Puppeteer：
  - 打开 Cards。
  - 点击导出菜单。
  - 验证三项存在。
  - 点击 Nodes CSV 并确认 download 触发。
  - 切回 Map console error 为 0。
