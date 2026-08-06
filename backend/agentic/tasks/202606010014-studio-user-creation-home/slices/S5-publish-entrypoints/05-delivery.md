# 05 交付总结与闭环

## 文档信息

- Task ID: 202606010548-studio-s5-publish-entrypoints
- 需求标题: Studio S5 入口深链与编辑器内公共发布
- 日期: 2026-06-01
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 新增文档和图资产的前端公共发布 / 下架 API 封装。
- Studio 文档卡片改为深链打开 `/workbench/doc?doc=<id>`。
- Doc 工作台支持按 query `doc` 启动加载指定文档。
- Doc 顶栏把原导出到 Space 的按钮改名为 Export to Space / 导出到项目，并新增公共发布 / 下架控件。
- Draw 顶栏在存在服务端 active 图时显示公共发布 / 下架控件，发布前读取 `latest_version_no` 并带 `expected_version_no`。
- 新增中英文 i18n 文案，覆盖发布、下架、未发布改动、409 冲突和 Export to Space。

### 2. 为什么这么改

- 用户需要同时区分“导出到项目文件树”和“发布到公共库”。本次把两条链路拆成不同按钮和不同文案，并让发布状态直接来自服务端详情/操作返回，避免前端猜测。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/lib/api.ts` | 修改 | 新增 `diagramSets.publish/unpublish`、`documents.publish/unpublish` 及发布状态类型 |
| `web/app/src/app/(dashboard)/studio/page.tsx` | 修改 | Studio doc 卡片跳转到 `/workbench/doc?doc=<id>` |
| `web/app/src/app/(dashboard)/workbench/doc/page.tsx` | 修改 | 读取 `?doc=`、加载发布态、接入 Doc publish/unpublish |
| `web/app/src/components/doc-workbench/DocWorkbenchShell.tsx` | 修改 | 原导出按钮改为 `onExportToSpace`，新增公共发布控件 |
| `web/app/src/app/(dashboard)/workbench/draw/DrawShell.tsx` | 修改 | 读取 Draw 发布态、处理 publish/unpublish、expected_version_no 与 409 |
| `web/app/src/app/(dashboard)/workbench/draw/components/layout/TopToolbar.tsx` | 修改 | 新增 `publishControl` 插槽 |
| `web/app/src/lib/i18n.tsx` | 修改 | 新增/调整中英文发布与 Export to Space 文案 |
| `agentic/tasks/202606010548-studio-s5-publish-entrypoints/*` | 新增 | 本任务需求、现状、设计、验证、交付与命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 不涉及。

#### 4.2 接口变更

- 是否有: 无后端接口变更；新增前端 API 封装。
- 详情:
  - `api.diagramSets.publish(id, { expected_version_no })`
  - `api.diagramSets.unpublish(id)`
  - `api.documents.publish(id, { expected_revision_id? })`
  - `api.documents.unpublish(id)`

#### 4.3 数据变更

- 是否有: 无。
- 详情: 不涉及。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要普通前端回滚预案。

#### 5.2 回滚方式

- 回退本任务前端文件改动并重新执行 `npm run build`。

### 6. 已知限制

- primary: 未连接真实后端做浏览器级发布/下架冒烟；本次验证边界为 build、类型检查和静态控制流检查。
- Doc publish MVP 按要求不传 `expected_revision_id`；API 封装已保留可选参数。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| API 方法 | 完成 | 新增图/文 publish/unpublish 方法与最小发布态类型 |
| Doc 深链 | 完成 | Studio doc 分支跳 query；Doc 页面 query 优先加载 |
| Doc Export to Space 改名 | 完成 | 顶栏按钮、对话框标题、提交和完成文案已改 |
| Doc 公共发布 | 完成 | `GET /documents/:id` 读取状态，publish/unpublish 返回更新状态 |
| Draw 公共发布 | 完成 | activeId 存在时显示；发布前保存、读取 latest_version_no、传 expected_version_no |
| i18n | 完成 | 新增/调整 `workbench.publish.*` 与 `workbench.doc.*` 中英文 key |
| build | 完成 | `npm run build` 通过 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | `api.ts` 新增四个方法 |
| AC-2 | 满足 | Studio 跳 `/workbench/doc?doc=<id>`；Doc 使用 `useSearchParams` |
| AC-3 | 满足 | `onExportToSpace` 和 Export to Space / 导出到项目文案 |
| AC-4 | 满足 | Doc publish/unpublish、状态 badge、409 toast |
| AC-5 | 满足 | Draw publish/unpublish、activeId 控制、expected_version_no、409 重试 |
| AC-6 | 满足 | 新增 `workbench.publish.*`、`workbench.doc.shell.exportToSpace` 等 key |
| AC-7 | 满足 | `npm run build` 通过 |

### 9. 验证证据汇总

- `npm run build` 在 `web/app` 通过。
- `git diff --check` 通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| primary: 未做真实后端浏览器冒烟 | 真实返回 shape 若偏离契约可能需补兼容 | 否 | 联调环境补一次 publish/unpublish 手工验证 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 建议发布到前端联调环境。
- 发布条件: `npm run build` 已通过。
- 灰度建议: 前端发布后优先人工检查 Doc / Draw 发布按钮。
- 监控观察点: publish / unpublish 的 409 与 5xx 错误。

### 12. 后续待办

- 联调环境用真实账号验证 Doc / Draw 发布、下架、409 冲突提示和 Studio 打开路径。

### 13. 最终结论

- 本次任务是否闭环: 已完成本地最小闭环。
- 如未闭环，阻塞点: 无。

---

## 症状级验证（primary，真实端点 + 浏览器）

隔离栈 server :8580 + dev :3210 + puppeteer。

- ✅ **Doc 深链 `?doc=<id>`**：新 context goto `/workbench/doc?doc=<id>` 载入正确文档（正文匹配）。
- ✅ **Doc 公共发布**：编辑器蓝色「Publish」按钮 → 真实鼠标点击 → `POST /documents/:id/publish` **200** → `/public/documents` 含该文档。
- ✅ **Export to Space 改名无撞名**：编辑器同时存在 蓝「Publish」(公共) + 深色「Export to Space」(导出) 两个按钮，文案区分清晰。
- ✅ **Doc 下架**：`POST /documents/:id/unpublish` 200 → `/public/documents` 不再含。
- ✅ 后端 publish/unpublish 直接 fetch 200（链路确认）。
- Draw 侧 publish/unpublish：`npm run build` 通过 + 后端 publish 端点已验；GUI 因 Monaco 编辑器需 CDN、headless 离线无法驱动击键（环境限制，与 S4 同；wiring 已 review）。

### 教训（重要）
首轮 puppeteer 误报「公共发布按钮点击不触发 API」，根因是 **dev server 的 HMR 未吃进 i18n.tsx 大改（staleness）**——旧文案让 Export-to-Space 按钮显示为「Publish」，选择器误点了它（打开导出对话框，非公共发布）。**清空 `.next/cache` 干净重启 dev 后真相显现：代码一直正确**，两按钮文案区分、公共发布 POST 200。再次印证：不轻信脏 dev 态，症状级验证要在干净构建上做。
