# 05 交付总结与闭环

## 文档信息

- Task ID: 202606180056-ua-cards-export-menu
- 需求标题: Cards 视图导出菜单
- 日期: 2026-06-18
- 负责人: Codex

## 第一部分：变更说明

### 1. 改了什么

- 新增 `CardsExportMenu`，把 Header 的单一导出按钮升级为弹出菜单。
- 支持导出 Overview JSON、Nodes CSV、Edges CSV。
- Nodes CSV 覆盖 layer、package、file、symbol；Edges CSV 复用 `model.relations`。
- 菜单支持外点击关闭和 Escape 关闭。
- 补齐中英文导出菜单文案和菜单样式。

### 2. 为什么这么改

UA 风格的工具栏需要让用户明确看到可选动作，而不是点击按钮后直接触发单一路径。把导出做成独立组件后，后续接 PNG/SVG、分享链接、当前视图导出时可以继续扩展同一入口，同时让 `CardsGraphView` 主组件少承担工具逻辑。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsExportMenu.tsx` | 新增 | 导出菜单、CSV/JSON 生成和下载 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader.tsx` | 修改 | 使用导出菜单替代旧导出按钮 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 修改 | 删除内联 `exportGraph` |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts` | 修改 | 增加中英文导出菜单文案 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css` | 修改 | 增加导出菜单样式 |
| `agentic/tasks/202606180056-ua-cards-export-menu/*` | 新增 | 任务分析、设计、验证和交付文档 |

### 4. 配置 / 接口 / 数据变更

- 配置变更：无。
- 接口变更：无。
- 数据变更：无持久化结构变更。

### 5. 风险与回滚

回滚本任务提交并重新部署 frontend。

## 第二部分：闭环验收

### 6. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 导出菜单 | 完成 | Header `导出` 点击后展示三项菜单 |
| Overview JSON | 完成 | 下载项目、层级和包摘要 JSON |
| Nodes CSV | 完成 | 下载节点表，真实验证 6869 行 |
| Edges CSV | 完成 | 下载 `model.relations` 边表 |
| 菜单关闭 | 完成 | 外点击和 Escape 关闭 |
| 部署验证 | 完成 | 已部署 3000 并完成 Puppeteer 冒烟 |

### 7. 验证证据汇总

- `git diff --check` 通过。
- `npm run test -- ua-cards-model geojson-api` 通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- Docker frontend 构建和重启成功。
- 3000 Cards 页面 HTTP 200。
- Puppeteer 导出菜单、CSV 下载、Escape 关闭、Map 切换验证通过，console error 为 0。

### 8. 最终结论

本任务已闭环。Cards 视图已具备可扩展导出菜单，当前支持 JSON/CSV 三种格式；后续 PNG/SVG 或分享链接可以直接挂入同一组件，不需要继续膨胀主视图。
