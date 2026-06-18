# 05 交付总结与闭环

## 文档信息

- Task ID: 202606180030-ua-cards-sidebar-panels
- 需求标题: Cards 视图侧栏面板模块化与 Info/Files tabs
- 日期: 2026-06-18
- 负责人: Codex

## 第一部分：变更说明

### 1. 改了什么

把 Cards 右侧栏拆成独立 `CardsSidebar`，并正式启用 UA 对齐的 `Info / Files` tabs：

- `Info` tab：保持当前项目概览 / 选中详情逻辑。
- `Files` tab：挂入已有文件列表，点击文件后复用 `revealNode` 定位，并自动回到 `Info` tab 展示文件详情。
- 面板代码拆分为 project overview、selection info、files、shared primitives。
- `CardsInfoPanels.tsx` 保留为 re-export 兼容层。

### 2. 为什么这么改

UA dashboard 的侧栏明确是 Info/Files tab 结构。我们之前已有 `FilesPanel` 和 CSS/i18n 预留，但没有挂到真实 UI。后续要继续做 Relationship Info Panel、路径说明和解释生成，侧栏必须先从主视图里独立出来。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSidebar.tsx` | 新增 | Cards 右侧栏壳、Info/Files tabs 和 tab 切换 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsPanelPrimitives.tsx` | 新增 | 面板共享小组件 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsProjectOverviewPanel.tsx` | 新增 | 项目概览面板 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsSelectionInfoPanel.tsx` | 新增 | 选中节点详情面板 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsFilesPanel.tsx` | 新增 | 文件列表面板 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsInfoPanels.tsx` | 修改 | 改为 re-export 兼容层 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 修改 | 接入 `CardsSidebar`，不再直接渲染 aside 内容 |
| `agentic/tasks/202606180030-ua-cards-sidebar-panels/*` | 新增 | 任务流程文档、验证记录和命令记录 |

### 4. 配置 / 接口 / 数据变更

- 配置变更：无。
- 接口变更：无。
- 数据变更：无。

### 5. 风险与回滚

回滚本任务提交并重新部署 frontend。

## 第二部分：闭环验收

### 6. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| Info / Files tabs | 完成 | 右侧栏可见并可切换 |
| 文件列表挂载 | 完成 | Files tab 展示 483 个文件按钮 |
| 文件定位 | 完成 | 点击文件后自动回到 Info 并展示文件详情 |
| 代码查看保持 | 完成 | 文件详情中「打开代码」可打开 dock |
| 部署到 3000 | 完成 | `codescalpel-frontend` 已用新镜像重建启动 |

### 7. 验证证据汇总

- `git diff --check` 通过。
- `npm run test -- ua-cards-model geojson-api` 通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- `docker compose -f deployments/docker-compose.yml build frontend` 通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 已重启 3000 frontend。
- `curl -I ...graph?view=cards` 返回 HTTP 200。
- Puppeteer Sidebar tabs 冒烟：Files tab、文件定位、代码查看可用，console error 为 0。
- Puppeteer Map 切换：MapLibre canvas 出现，console error 为 0。

### 8. 最终结论

已闭环。Cards 侧栏模块化与 Info/Files tabs 完成并部署到 3000，后续可以继续在 `CardsSidebar` / panels 上推进 Relationship Info Panel 和路径说明。
