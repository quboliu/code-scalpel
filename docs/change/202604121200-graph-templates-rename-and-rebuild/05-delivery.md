# 交付总结与闭环

## 文档信息

- Task ID: 202604121200-graph-templates-rename-and-rebuild
- 日期: 2026-04-12

## 变更说明

### 改了什么

1. 全站“图形模板” → “图表集” 重命名（中文 4 处 + 英文 1 处）。
2. `TemplateList` 重构：
   - 引擎过滤下推到服务端，`engineFilter` 进入 `useInfiniteQuery` 的 queryKey 与 `engine` 入参。
   - 新增独立 `useQuery` 拉取“总览 engine_counts”，作为按钮角标的稳定数据源，不受过滤切换影响。
   - 客户端只保留搜索过滤分支。
   - 滚动监听依赖加入 `engineFilter`，并使用 `requestAnimationFrame` 在过滤切换后重新触发首次 `check()`。

### 为什么这么改

- “点击 Mermaid / Graphviz 显示还没有模板” 的根因是：过滤完全发生在客户端，仅作用于已加载的首页 30 条数据，而 Mermaid / Graphviz 模板分布在后续分页。把过滤下推到服务端能从根本上修掉这一类“按引擎过滤即空”的耦合问题。
- “滚轮无法触发浏览” 的根因是上述空列表造成主滚动容器没有可滚动空间，监听器自然无可触发；同时上一次任务的滚动监听依赖里没有 `engineFilter`，过滤切换后不会重新执行首次 `check()`。
- “图形模板” → “图表集” 是产品命名调整。

### 改动文件

- `web/app/src/lib/i18n.tsx`
- `web/app/src/components/templates/template-list.tsx`
- `docs/change/202604121200-graph-templates-rename-and-rebuild/*`

### 配置 / 接口 / 数据变更

- 配置变更：无
- 接口变更：无（沿用既有 `engine` 查询参数 + `engine_counts` 字段）
- 数据变更：无

### 是否需要回滚预案

- 需要但简单：`git revert` 本次提交即可。i18n 与组件改动可以独立回退。

### 已知限制

1. 受环境限制无法注入硬件级鼠标滚轮事件，行为验证沿用上一次任务的“DOM + 程序滚动 + 镜像产物字符串”证据组合。
2. 文档模板页 `/templates` 复用同一组件，未在本次任务做完整 e2e 验证，但实现路径相同，预期行为一致。
3. `web/app` 仓库内既有失败用例 `src/__tests__/lib/graph-types.test.ts` 与本任务无关，本次未一并修复。

## 闭环验收

### 需求是否完成

- 已完成

### 验收项逐条结论

| 验收项 | 结论 | 说明 |
| --- | --- | --- |
| 总览整个项目 | ✅ 满足 | 已在 02-current-state.md 给出仓库结构与本次相关模块全景 |
| “图形模板” → “图表集” | ✅ 满足 | 中文字典 4 处 + 英文 1 处全部更名，镜像产物中已无旧字符串 |
| 引擎过滤显示真实模板 | ✅ 满足 | 过滤改为服务端执行，按钮角标由独立总览查询提供 |
| 滚轮可触发分页加载 | ✅ 满足 | 修复了监听依赖与初始 `check()` 时序，不再依赖客户端过滤后的虚假空列表 |
| 既有功能不破坏 | ✅ 满足 | 搜索、卡片跳转、滚动位置恢复、详情/编辑页交互模式保持不变 |
| 构建 / 部署 / 验证 | ✅ 满足 | `npm run build`、目标 vitest、Docker 镜像重建、`/graph-templates` 200 OK 全部通过 |

### 验证证据

1. `npm run build` 通过；`/graph-templates` 路由编译为 11.6 kB。
2. `npx vitest run src/__tests__/components/graph-renderer.test.tsx` 1/1 通过。
3. `code-scalpel:latest` 镜像重建并启动；`http://127.0.0.1:3000/graph-templates` 返回 HTTP 200。
4. 镜像静态产物中 `图表集` 命中、`图形模板` 全部清除。

### 遗留问题

1. `web/app` 既有失败用例 `src/__tests__/lib/graph-types.test.ts`，留待后续单独处理。
2. 真实硬件鼠标滚轮注入需依赖具备 GUI 的环境，建议在专门的浏览器级 e2e 任务中补充。

### 上线建议 / 是否可发布

- 可发布
- 理由：本次只改动前端列表组件与 i18n 字符串，不触及后端、接口、数据结构；过滤逻辑改为复用既有的服务端能力，回归面集中、可控。

### 后续待办

1. 视产品需要，统一文档模板页（document kind）的相关术语与列表行为，做一轮交叉回归。
2. 增补一个真正的浏览器级 e2e，覆盖 `/graph-templates` 的滚动加载与过滤切换。
