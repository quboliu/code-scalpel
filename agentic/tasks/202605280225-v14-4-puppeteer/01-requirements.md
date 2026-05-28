# 01 需求分析

## 文档信息

- Task ID: 202605280225-v14-4-puppeteer
- 需求标题: v1.4 #4 puppeteer 自动化截图归档
- 日期: 2026-05-28
- 负责人: Codex
- 关联需求/工单: v1.4 #4

## 1. 需求背景

### 1.1 业务背景

v1.3.0 release 验证中，图谱页面截图没有形成稳定自动化流程，只留下有限视觉证据。v1.4 #4 需要补齐默认样例的真实图谱截图归档，让 release 证据可重复生成并入库。

### 1.2 触发原因

`agentic/tasks/202605280225-v14-4-puppeteer/brief.md` 指定新增 puppeteer 自动化脚本，自动登录、遍历 7 个默认样例，并将项目列表页和图谱页截图输出到 `docs/release/v1.3.1-screenshots/`。

### 1.3 当前痛点

- 现有截图不是按 7 个默认样例批量生成。
- 登录态依赖前端 localStorage，手工截图容易受到 session、origin 和页面加载时机影响。
- release 验证需要可复跑的截图脚本和 PNG 归档。

## 2. 目标与非目标

### 2.1 目标

- 新增 `scripts/snapshot-samples.sh` 作为一键入口。
- 新增 `scripts/snapshot-samples.mjs` 实施登录、项目发现、页面等待和截图。
- 新增 `scripts/package.json`，将 puppeteer 安装限定在 `scripts/node_modules`。
- 生成 `docs/release/v1.3.1-screenshots/00-projects-list.png` 和 7 张默认样例图谱 PNG。
- 验证脚本跑通，8 张 PNG 均大于 30KB，并 spot check 至少 2 张图谱确实渲染节点。

### 2.2 非目标

- 不改 frontend、worker、后端 API、docker-compose 或部署配置。
- 不改变默认样例 seed 逻辑。
- 不做 git commit。

## 3. 输入与输出

### 3.1 输入

- 用户输入: 目标截图目录、7 个默认样例名、登录账号 `admin@codescalpel.local` / `Admin123456!`。
- 系统输入: 已运行的 stack，frontend `http://localhost:3000`，API `http://localhost:8080`。
- 依赖输入: `/api/v1/auth/login`、`/api/v1/projects`、`/codesets/<id>/graph` 页面。

### 3.2 输出

- 页面/接口输出: 项目列表页截图和 7 个图谱页截图。
- 数据输出: `docs/release/v1.3.1-screenshots/*.png`。
- 日志/指标输出: 脚本 console 输出截图路径、PNG 大小和节点数量 spot check 结果。

## 4. 影响范围

### 4.1 涉及模块

- `scripts/`: 新增截图脚本和独立 npm 依赖声明。
- `docs/release/v1.3.1-screenshots/`: 新增 release 截图归档。
- `agentic/tasks/202605280225-v14-4-puppeteer/`: 新增任务过程文档。

### 4.2 涉及接口

- `POST /api/v1/auth/login`
- `GET /api/v1/projects?page_size=100`
- 前端路由 `/codesets` 和 `/codesets/<id>/graph`

### 4.3 涉及配置

- 仅脚本环境变量: `FRONTEND_URL`、`API_URL`、`SNAPSHOT_OUT_DIR`、`SNAPSHOT_EMAIL`、`SNAPSHOT_PASSWORD`、`CHROMIUM_PATH`。

### 4.4 涉及数据/存储

- 本地生成 PNG 文件。
- 本地生成 `scripts/package-lock.json` 和 `scripts/node_modules/` 时，`node_modules/` 不入库。

### 4.5 涉及部署/运维

- 无部署变更。脚本假设现有 stack 已经运行。

## 5. 约束条件

- 技术约束: puppeteer 依赖安装在 `scripts/` 下；图谱页等待 `.react-flow`。
- 时间约束: 当前任务内完成脚本、截图、验证和文档闭环。
- 兼容性约束: 不改现有前后端行为。
- 安全/权限约束: 仅使用本地默认 admin 账号；token 仅注入浏览器 localStorage，不写入仓库。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 图谱 ELK 布局耗时超过固定等待 | 截图出现 loading 或空图 | 中 | 等待 `.react-flow` 后，再等待 `.react-flow__node` 和稳定延迟 |
| localStorage key 写错 | 前端 API 请求未带 Bearer token | 低 | 通过源码和实际 API 流程确认 key 为 `token` |
| 默认样例名称缺失或顺序变化 | 无法生成完整 7 张图谱 | 中 | 以固定样例名映射查找，缺失时脚本 fail fast |
| PNG 只截到错误页 | release 证据无效 | 中 | 验证文件大小并在脚本中统计 DOM 节点数量 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 一键脚本可运行 | `bash scripts/snapshot-samples.sh` 正常退出 |
| AC-2 | 截图数量正确 | `docs/release/v1.3.1-screenshots/` 有 8 张 PNG |
| AC-3 | 截图非空白 | 每张 PNG 大于 30KB |
| AC-4 | 图谱渲染真实节点 | 至少 2 张图谱 spot check 到 `.react-flow__node` 数量大于 0 |
| AC-5 | 变更范围受控 | 不修改 frontend、worker、docker-compose，不提交 git commit |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 实际 localStorage token key、图谱页 selector 和默认样例项目 ID。
- 是否存在阻塞: 无。
