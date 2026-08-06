# 01 需求分析

## 文档信息

- Task ID: 202606191149-ua-cards-live-smoke
- 需求标题: Cards 视图 UA 对标 live 冒烟脚本
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: 用户直接指派

## 1. 需求背景

### 1.1 业务背景

Cards 视图承载 Understand Anything 风格的图谱浏览体验。部署到 3000 后，目前关键交互主要依赖人工检查，缺少可重复的 live 症状级门禁。

### 1.2 触发原因

需要沉淀一个可在仓库内运行的 Puppeteer 脚本，每次部署后用真实浏览器、真实前后端 endpoint 验证 Cards 关键 UA 交互。

### 1.3 当前痛点

- 人工验证容易漏掉 console error、侧栏裁切、Files 搜索、Knowledge 节点详情、Learn tour 等回归。
- 已有 `.agents/skills/frontend-verify/verify.cjs` 是 dev-time skill harness，不是仓库内稳定入口。
- 密码和 token 必须只走环境变量，不能写死或落盘。

## 2. 目标与非目标

### 2.1 目标

- 新增仓库内可运行脚本，默认访问 `/codesets/<id>/graph?view=cards`。
- 读取 `CS_BASE_URL`、`CS_API_URL`、`CS_EMAIL`、`CS_PASSWORD`，可选 `CS_CODESET_ID`，并兼容已有 `CS_TOKEN`/`CS_CHROMIUM`/`CS_VIEWPORT`。
- 验证页面无 console error、Cards canvas 出现、视图切换/模式按钮存在、Files tab 可打开并搜索、Knowledge mode 可选中节点并出现 info/relation panel、Learn tab 可启动 tour、Filter panel 未被右侧裁切。
- 输出结构化摘要；失败时 non-zero exit，并给出可读原因；不输出敏感密码/token。
- 补充最小说明与可离线执行的 `--help`/dry-run 校验。
- 完成后 commit，不 push。

### 2.2 非目标

- 不修改 Cards UI 组件本体。
- 不修改 Project Overview 或 Learn 面板实现。
- 不引入大范围配置、CI、Docker 或部署脚本改动。
- 不 mock API，不用静态 fixture 替代真实 endpoint。

## 3. 用户故事（User Stories）

1. 作为发布验证者，我希望用一条脚本命令验证 Cards live 页面关键交互，以便每次部署后快速发现明显 UA 回归。
2. 作为前端维护者，我希望失败摘要能指出具体失败检查项，以便快速定位是登录、加载、canvas、Files、Knowledge、Learn 还是 Filter panel 问题。
3. 作为仓库协作者，我希望脚本不保存或打印密码/token，以便验证流程符合凭证纪律。
4. 作为并行开发者，我希望改动只限 smoke 脚本和说明文档，以便不会影响正在改动的 Learn 面板与 Project Overview。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 运行脚本命令与环境变量。
- 系统输入: `CS_BASE_URL`、`CS_API_URL`、`CS_EMAIL`、`CS_PASSWORD`、可选 `CS_CODESET_ID`、可选 `CS_TOKEN`。
- 依赖输入: live 前端、live API、Chromium、Puppeteer 依赖。

### 4.2 输出

- 页面/接口输出: 真实浏览器中的 Cards 页面交互结果。
- 数据输出: JSON 结构化摘要，包含每项检查的状态、关键 DOM 计数/几何、失败原因。
- 日志/指标输出: console error 计数与已脱敏错误摘要。

## 5. 影响范围

### 5.1 涉及模块

- `scripts/` 下新增 Cards live smoke 脚本。
- `scripts/README.md` 或相邻轻量说明。
- `agentic/tasks/202606191149-ua-cards-live-smoke/` 任务文档。

### 5.2 涉及接口

- 前端路由 `/codesets/<id>/graph?view=cards`。
- 认证接口沿用 frontend-verify harness 的 `/auth/login`。

### 5.3 涉及配置

- 可选新增 npm script；不调整构建、部署、Docker 配置。

### 5.4 涉及数据/存储

- 不修改数据库结构。
- 只在浏览器 localStorage 写入登录态；不落盘密码/token。

### 5.5 涉及部署/运维

- 脚本用于部署后验证；本任务不部署、不启动 Docker 栈。

## 6. 约束条件

- 技术约束: 使用真实 Puppeteer 浏览器和真实 endpoint；优先复用 `.agents/skills/frontend-verify/verify.cjs`。
- 时间约束: 做最小可维护脚本，不扩展为完整 E2E 框架。
- 兼容性约束: 不依赖特定 Cards 业务内容的固定文案；优先使用已有 `data-testid` 和几何断言。
- 安全/权限约束: 密码/token 只读环境变量；输出不得包含敏感值。
- 协作约束: 不 revert 其他人的改动；不改 Cards UI 本体、Learn 面板、Project Overview。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| live 数据集中没有知识节点或 tour 数据 | Knowledge/Learn 断言可能失败 | 中 | 失败摘要明确指出数据前置条件；支持 `CS_CODESET_ID` 指定合适数据集 |
| endpoint 或登录态结构变化 | 脚本无法进入页面 | 中 | 复用 frontend-verify harness，失败项标记为认证/导航失败 |
| UI test id 被后续重构删除 | 脚本报选择器缺失 | 中 | 选择器集中定义，摘要显示缺失 test id |
| 页面异步加载慢 | 假阴性 | 中 | 使用 `waitForSelector`/`waitForFunction` 与 settle 时间，超时信息可读 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | CLI 输入与凭证纪律 | 脚本读取要求的 env，`--help` 不触网且不打印密码/token | US-3 |
| AC-2 | Cards live 症状级检查 | 正常运行覆盖页面加载、canvas、按钮、Files、Knowledge、Learn、Filter panel | US-1 |
| AC-3 | 失败可诊断 | 任一检查失败时 exit non-zero，JSON 摘要列出失败项和原因 | US-2 |
| AC-4 | 变更范围受控 | 只新增 smoke 脚本、轻量说明和任务文档，不改 UI 本体/Project Overview | US-4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: live 运行时需提供可登录凭证和包含 Cards 数据的 codeset；如未传 `CS_CODESET_ID`，脚本需能从 API 尝试解析默认 codeset。
- 是否存在阻塞: 无实现阻塞；live 完整冒烟取决于本地是否有可用 3000/8080 服务与凭证。
