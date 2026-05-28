# 02 现状分析

## 文档信息

- Task ID: 202605280225-v14-4-puppeteer
- 需求标题: v1.4 #4 puppeteer 自动化截图归档
- 日期: 2026-05-28
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: 当前没有专用的默认样例截图入口。
- 关键服务: API `POST /api/v1/auth/login`、`GET /api/v1/projects`、`GET /api/v1/projects/<id>/graph`。
- 关键页面: `web/app/src/app/(dashboard)/codesets/page.tsx`、`web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`、`web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/V2GraphPage.tsx`。
- 配置位置: 前端 API client 在 `web/app/src/lib/api.ts`，认证状态在 `web/app/src/stores/useAuthStore.ts`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `scripts/snapshot-samples.sh` | 新的一键截图入口 | 是，新增 |
| `scripts/snapshot-samples.mjs` | 新的 puppeteer 实施脚本 | 是，新增 |
| `scripts/package.json` | scripts 目录独立 puppeteer 依赖 | 是，新增 |
| `web/app/src/stores/useAuthStore.ts` | 登录成功后写入 localStorage `token` | 否 |
| `web/app/src/lib/api.ts` | 从 localStorage `token` 注入 Bearer header | 否 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` | 默认分发到 React Flow V2 图谱页 | 否 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/components/V2GraphView.tsx` | 渲染 `.react-flow` 和 `.react-flow__node` | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
snapshot-samples.mjs
  -> POST http://localhost:8080/api/v1/auth/login
  -> GET http://localhost:8080/api/v1/projects?page_size=100
  -> page.goto(http://localhost:3000)
  -> page.evaluate(localStorage.setItem('token', token))
  -> page.goto(/codesets)
  -> page.screenshot(00-projects-list.png)
  -> page.goto(/codesets/<id>/graph)
  -> waitForSelector('.react-flow')
  -> waitForSelector('.react-flow__node')
  -> page.screenshot(01..07-*-graph.png)
```

### 2.2 关键调用说明

- `/api/v1/auth/login` 实测返回 JSON key: `token` 和 `user`。
- `/api/v1/projects?page_size=100` 实测返回 7 个默认样例。
- 前端 API client 使用 `localStorage.getItem('token')` 注入 `Authorization: Bearer <token>`。
- 图谱页默认 engine 为 `rf`，渲染 React Flow DOM class `.react-flow`。

## 3. 当前实现机制

### 3.1 功能行为

- `/codesets` 使用 React Query 调 `api.projects.list()` 渲染项目卡片。
- `/codesets/<id>/graph` 默认加载 V2 React Flow 图谱。
- V2 图谱先从 API 拉取 project 与 graph，再经 ELK layout 生成 React Flow 节点。

### 3.2 关键逻辑

- `useAuthStore` 登录成功时写入 `localStorage.setItem('token', response.token)`。
- `fetchRaw` 每次请求从 `localStorage.getItem('token')` 读取 token。
- `V2GraphView` 布局完成后会渲染 `.react-flow__node`。

### 3.3 已有保护/约束

- API 请求失败会抛 `ApiError`，页面会显示错误状态。
- 图谱没有节点时不会渲染 React Flow 节点，只显示空态。
- React Flow 加载和 ELK layout 是异步过程，需要等待节点 DOM。

## 4. 已知问题

- 当前仓库没有 `snapshot-samples` 脚本。
- `agentic/tasks/202603100322-_template/` 没有 `commands.md` 模板，只能按 AGENTS.md 表格规则新建。
- `scripts/node_modules/puppeteer` 尚未安装，需要脚本首次运行时安装。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `scripts/` 自动化脚本。
- `docs/release/` release 截图证据。
- `agentic/tasks/202605280225-v14-4-puppeteer/` 任务闭环文档。

### 5.2 相关接口

- `POST /api/v1/auth/login`
- `GET /api/v1/projects?page_size=100`
- `GET /api/v1/projects/<id>/graph?max_nodes=800`

### 5.3 相关配置

- 默认 frontend: `http://localhost:3000`
- 默认 API: `http://localhost:8080/api/v1`
- 默认输出目录: `docs/release/v1.3.1-screenshots`

### 5.4 相关表结构 / 存储结构

- 无数据库结构变更。
- 只读取现有项目和图谱数据。

## 6. 上下游影响

### 6.1 上游依赖

- 已运行的本地 stack。
- 默认 admin 用户可登录。
- 7 个默认样例已 seed 且图谱数据已生成。
- 本机可安装 npm 包并可运行 Chromium。

### 6.2 下游影响

- release 文档可引用新增 PNG 作为视觉证据。
- 后续 release 可复用脚本重新生成截图。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，缺少批量截图脚本和截图归档。
- 主要缺口: 脚本入口、puppeteer 实施、输出 PNG、验证记录。
- 后续设计重点: 用 API 登录降低 UI 登录脆弱性；用固定样例名映射保证输出顺序；用 DOM 节点数量和 PNG 大小验证截图有效。
