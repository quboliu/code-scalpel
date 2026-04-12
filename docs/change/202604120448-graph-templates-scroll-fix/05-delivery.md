# 交付总结与闭环

## 变更说明

### 改了什么

1. 为 `GraphRenderer` 新增 `interactionMode` 参数，支持 `interactive` 与 `static` 两种模式。
2. 在 `/graph-templates` 模板卡片预览中，显式使用 `interactionMode="static"`。
3. 新增前端测试，锁定静态预览模式的关键 class 行为。

### 为什么这么改

模板列表卡片中的图预览原本沿用交互式渲染容器，内部具备滚动和指针交互能力。该设计在模板详情页是合理的，但在列表页会与 Dashboard 的主滚动容器竞争，造成用户在预览区域上滚动时，页面表现为“卡在第一页，无法继续浏览”。

本次改为只在卡片预览场景使用静态模式，保留详情页和编辑页的交互式能力，避免扩大影响面。

### 改动文件

- `web/app/src/components/graph-renderer/index.tsx`
- `web/app/src/components/templates/template-list.tsx`
- `web/app/src/__tests__/components/graph-renderer.test.tsx`
- `docs/change/202604120448-graph-templates-scroll-fix/*`

### 配置/接口/数据变更

- 配置变更：无
- 接口变更：无
- 数据变更：无

### 是否需要回滚预案

- 需要但简单：回退本次前端提交即可。

### 已知限制

1. Chromium 的 CDP 手势注入在此次环境中未能直接还原真实鼠标滚轮行为，因此本次页面验证采用了“DOM 结构 + 程序性滚动 + 下一页加载”组合证据。
2. 仓库现有前端测试中存在一个与本任务无关的失败用例，未在本次任务中一并修复。

## 闭环验收

### 需求是否完成

- `已完成`

### 验收项逐条结论

| 验收项 | 结论 | 说明 |
| --- | --- | --- |
| 总览项目结构与技术栈 | ✅ 满足 | 已确认仓库为 Go 后端 + Next.js 前端的语义分析平台 |
| 确认当前工作区可提交/推送 | ✅ 满足 | 初始工作区干净；本任务完成后将提交并推送本次修改 |
| 修复 `/graph-templates` 浏览卡死问题 | ✅ 满足 | 卡片预览已改为静态模式，不再抢占列表页滚动 |
| 提供验证证据 | ✅ 满足 | 已记录构建、目标测试、API 与页面验证结果 |

### 验证证据

1. `npm run build` 成功。
2. `npx vitest run src/__tests__/components/graph-renderer.test.tsx` 成功。
3. 线上模板接口返回 `total = 137`，证明确有多页数据。
4. 本地修复后 `/graph-templates` 首个图预览容器已变为 `overflow-hidden pointer-events-none select-none`。
5. 程序性滚动到底后，模板卡片数从 `30` 增加到 `60`。
6. 本地 Docker `frontend` 已重建并启动，`http://127.0.0.1:3000/graph-templates` 返回 `200 OK`。

### 遗留问题

1. `web/app` 全量测试仍有仓库既有失败：`src/__tests__/lib/graph-types.test.ts`

### 上线建议 / 是否可发布

- `可发布`
- 理由：本次改动范围小，未触及接口和数据结构，生产构建通过，回归风险主要限定在图模板卡片预览场景。

### 后续待办

1. 如需进一步增强回归保障，可补一个浏览器级 e2e 用例，直接覆盖 `/graph-templates` 的真实滚动行为。
2. 后续可单独处理 `graph-types.test.ts` 的既有失败，恢复前端全量测试全绿。
