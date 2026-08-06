# 05 交付总结与闭环

## 文档信息

- Task ID: 202606010407-studio-frontend-page
- 需求标题: Studio 前端页（/studio）
- 日期: 2026-06-01
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 新增 Studio API client 类型与 `api.studio.listAssets(params)`。
- 新增 `/studio` 前端页面，提供跨类型资产列表、筛选、debounce 搜索、加载更多、新建菜单、卡片点击进入编辑器、空/错/载态。
- 顶部导航新增「Studio / 工作室」入口。
- i18n 增加 Studio 页面所需中英文文案。

### 2. 为什么这么改

- ADR 0010 已确定 Studio 是用户级跨类型创作聚合视图，不是新存储容器。
- 后端已提供 owner 隔离后的 `/studio/assets` 聚合接口，前端只消费该接口，不重新合并图与文档数据源。
- Doc workbench 深链属于 S5，本任务只保留 TODO 并按要求跳 `/workbench/doc`。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/lib/api.ts` | 修改 | 新增 Studio 资产类型、列表参数/响应类型与 `api.studio.listAssets` |
| `web/app/src/lib/i18n.tsx` | 修改 | 新增 `layout.studio` 与 `studio.assets.*` 中英文文案 |
| `web/app/src/components/layout/top-navbar.tsx` | 修改 | 顶栏新增 `/studio` 导航项，图标使用 `LayoutGrid` |
| `web/app/src/app/(dashboard)/studio/page.tsx` | 新增 | Studio 页面主体、筛选、搜索、分页、卡片、新建菜单和状态视图 |
| `agentic/tasks/202606010407-studio-frontend-page/*` | 新增 | 任务需求、现状、设计、验证、交付与命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 否。
- 详情: 无。

#### 4.2 接口变更

- 是否有: 仅前端新增调用。
- 详情: 新增消费 `GET /studio/assets?type=&status=&q=&page=&page_size=`，不改后端。

#### 4.3 数据变更

- 是否有: 否。
- 详情: 无。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要轻量回滚预案。

#### 5.2 回滚方式

- 移除本任务新增前端文件和相关 API/i18n/导航变更即可。

### 6. 已知限制

- Doc workbench 暂不支持按 id 深链，文档卡片先跳 `/workbench/doc`。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| API client | ✅ 完成 | `api.studio.listAssets(params)` 已接入 `fetchApi` |
| i18n | ✅ 完成 | `layout.studio` 与 `studio.assets.*` 已有中英文 |
| 导航 | ✅ 完成 | TopNavbar 新增 `/studio` |
| Studio 页面 | ✅ 完成 | 列表、筛选、搜索、加载更多、新建菜单、卡片路由、空/错/载态完成 |
| 验证 | ✅ 部分完成 | `npm run build` 通过；dev server 冒烟受沙箱端口限制未执行 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | ✅ 满足 | `api.studio.listAssets` 类型化调用 `/studio/assets` |
| AC-2 | ✅ 满足 | 新增 `layout.studio`、`studio.assets.*` 中英文 key；组件无硬编码中文 UI 文案 |
| AC-3 | ✅ 满足 | TopNavbar 新增 `/studio`，位于 `/workbench` 前 |
| AC-4 | ✅ 满足 | 页面支持 type/status、300ms debounce 搜索、page/page_size 加载更多 |
| AC-5 | ✅ 满足 | 卡片展示标题、engine/doc kind、draft/published、未发布改动、相对更新时间 |
| AC-6 | ✅ 满足 | 图跳 Draw hash 深链；文档跳 `/workbench/doc` 并保留 S5 TODO |
| AC-7 | ✅ 满足 | 新建菜单、空态、错误态、加载骨架完成 |
| AC-8 | ✅ 满足 | `npm run build` 通过；dev server 冒烟受沙箱限制已说明 |

### 9. 验证证据汇总

- `npm ci --prefer-offline --no-audit --no-fund` 成功安装依赖。
- `npm run build` 成功，输出包含 `✓ Compiled successfully` 与 `/studio` 路由。
- `next dev` 监听端口被沙箱拒绝，`listen EPERM`，无法做本地浏览器冒烟。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| Doc workbench 暂无按 id 深链 | 文档卡片不能直接打开指定文档 | 否 | S5 接 `?doc=<id>` |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 建议在补一次真实浏览器/API 冒烟后发布。
- 发布条件: 在允许监听端口且后端可用的环境访问 `/studio`，确认接口返回、空态和卡片跳转。
- 灰度建议: 前端功能入口可正常发布；关注 Studio API 错误率。
- 监控观察点: `/api/v1/studio/assets` 请求状态、前端 console。

### 12. 后续待办

- S5 为 Doc workbench 接入 `?doc=<id>` 深链。

### 13. 最终结论

- 本次任务是否闭环: 代码与最小构建验证已闭环；真实服务冒烟受当前沙箱限制未完成。
- 如未闭环，阻塞点: 无代码阻塞；仅本地端口监听环境限制。
