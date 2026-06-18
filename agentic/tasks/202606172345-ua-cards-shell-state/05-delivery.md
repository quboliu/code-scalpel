# 05 交付总结与闭环

## 文档信息

- Task ID: 202606172345-ua-cards-shell-state
- 需求标题: Cards 视图 UA Shell 与画布外壳继续拆分
- 日期: 2026-06-17
- 负责人: Codex

## 第一部分：变更说明

### 1. 改了什么

把 Cards 视图的 UA 工作台外壳继续从 `CardsGraphView` 中拆出：

- `CardsHeader`：承载地图/Cards 切换、层级按钮、工具按钮、筛选入口、语言和主题切换。
- `CardsGraphCanvas`：承载 React Flow 画布、自动 fit view、选中节点定位、面包屑和 tour 浮层。
- `CardsBreadcrumb`：承载项目/层级/包的导航提示。
- `CardsOnboardingOverlay`：承载首次使用引导弹窗。
- `CardsGraphView`：保留状态编排、数据模型、主布局与弹窗挂载。

### 2. 为什么这么改

上一轮已经完成 Cards 数据模型与页面骨架的第一步接入。为了继续对标 Understand Anything 的完整 UI/交互，需要先把 header、canvas、onboarding 这类 shell 区域变成独立模块，避免后续搜索、详情、路径、浮层、快捷键等功能继续堆在一个大文件里。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader.tsx` | 新增 | UA 顶部工作台 header 与工具入口 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsBreadcrumb.tsx` | 新增 | Cards 画布面包屑 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphCanvas.tsx` | 新增 | React Flow 画布、fit view 与 tour 浮层 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsOnboardingOverlay.tsx` | 新增 | 首次使用引导弹窗 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 修改 | 接入新 shell 组件，移除内联大块 JSX 与内联子组件 |
| `agentic/tasks/202606172345-ua-cards-shell-state/*` | 新增 | 任务流程文档、验证记录和命令记录 |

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
| 拆分 Cards header | 完成 | `CardsHeader` 独立承载顶部工具区 |
| 拆分 Cards canvas | 完成 | `CardsGraphCanvas` 独立承载 React Flow 与视口副作用 |
| 拆分 onboarding | 完成 | `CardsOnboardingOverlay` 独立承载引导弹窗 |
| 保持现有交互 | 完成 | 浏览器验证搜索、筛选、路径弹窗、Map 切换均通过 |
| 部署到 3000 | 完成 | `codescalpel-frontend` 已用新镜像重建启动 |

### 7. 验证证据汇总

- `npm run test -- ua-cards-model geojson-api` 通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- `docker compose -f deployments/docker-compose.yml build frontend` 通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 已重启 3000 frontend。
- `curl -I ...graph?view=cards` 返回 HTTP 200。
- Puppeteer Cards 冒烟：8 个节点、6 条边，搜索、筛选面板、路径弹窗可用，console error 为 0。
- Puppeteer Map 切换：MapLibre canvas 出现，Cards 搜索消失，console error 为 0。

### 8. 最终结论

已闭环。Cards 视图外壳拆分完成并部署到 3000，当前行为保持可用，后续可以继续在独立模块上推进 Understand Anything 全量能力接入。
