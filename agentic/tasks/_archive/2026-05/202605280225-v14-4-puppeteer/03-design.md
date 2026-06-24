# 03 方案设计

## 文档信息

- Task ID: 202605280225-v14-4-puppeteer
- 需求标题: v1.4 #4 puppeteer 自动化截图归档
- 日期: 2026-05-28
- 负责人: Codex

## 1. 设计目标

- 提供可复跑的一键截图流程。
- 避免 UI 登录流程带来的 selector 和导航不稳定。
- 固定 7 个默认样例输出顺序和文件名。
- 截图后自动做基础有效性检查，失败时非零退出。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 通过登录页输入账号密码，再进入页面截图 | 更接近真实用户流程 | 依赖登录 UI 文案和跳转，跨 origin/session 更脆弱 | 否 |
| B | 直接调用 API 登录拿 token，注入 localStorage 后截图 | 快速、稳定、符合 brief 指定方向 | 需要确认 localStorage key | 是 |
| C | 直接调用图谱 API 生成自定义 HTML 再截图 | 不依赖前端页面 | 不能证明真实图谱页渲染 | 否 |

## 3. 最终方案

### 3.1 方案说明

- `scripts/snapshot-samples.sh` 进入 `scripts/` 目录，若缺少 `node_modules/puppeteer` 则执行 `npm install`，再运行 `snapshot-samples.mjs`。
- `scripts/snapshot-samples.mjs` 使用 Node fetch 调 API 登录并读取项目列表。
- 打开 frontend origin 后通过 `page.evaluate` 写入 `localStorage.setItem('token', token)`，并设置 `locale=zh` 与图谱主题。
- 进入 `/codesets` 截 `00-projects-list.png`。
- 按固定样例名映射查找 project ID，并依序打开 `/codesets/<id>/graph`。
- 每个图谱页等待 `.react-flow` 和 `.react-flow__node`，再延迟等待布局稳定后截图。
- 脚本统计 PNG 文件大小和 `.react-flow__node` 数量；任何截图小于等于 30KB 或节点数为 0 时失败。

### 3.2 选择理由

- 与现有前端认证实现一致，实际 token key 为 `token`。
- 复用真实 `/codesets` 和 `/codesets/<id>/graph` 页面，产物可作为 release 视觉证据。
- 脚本与前后端业务代码隔离，回滚简单。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `scripts/snapshot-samples.sh` | 新增一键入口 |
| 代码 | `scripts/snapshot-samples.mjs` | 新增 puppeteer 截图流程 |
| 配置 | `scripts/package.json` | 新增 scripts 层 puppeteer 依赖 |
| 文档 | `agentic/tasks/202605280225-v14-4-puppeteer/01-05 + commands.md` | 任务闭环文档 |
| 归档 | `docs/release/v1.3.1-screenshots/*.png` | 新增 8 张截图 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 路径: 无新增或修改接口。
- 请求: 脚本调用现有 `POST /auth/login` 和 `GET /projects?page_size=100`。
- 响应: 使用现有 `token`、`user`、`projects`、`total` 字段。
- 兼容性: 不影响现有前后端消费者。

### 5.2 数据结构变更

- 无业务数据结构变更。

### 5.3 配置变更

- 新增脚本环境变量覆盖能力:
  - `FRONTEND_URL`
  - `API_URL`
  - `SNAPSHOT_OUT_DIR`
  - `SNAPSHOT_EMAIL`
  - `SNAPSHOT_PASSWORD`
  - `CHROMIUM_PATH`

## 6. 兼容性影响

- 向后兼容: 完全兼容，新增脚本不改变运行时逻辑。
- 前端兼容: 使用现有 localStorage key `token` 和现有 routes。
- 数据兼容: 只读现有项目和图谱。
- 部署兼容: 不改部署配置。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| puppeteer 下载 Chromium 耗时或失败 | 首次脚本运行失败 | 支持 `CHROMIUM_PATH`，默认优先使用 `/usr/bin/chromium` | `npm install` 和 launch 日志 |
| 图谱节点布局未完成 | 截图只包含框架或 loading | 等待 `.react-flow__node`，并增加稳定延迟 | 节点数量输出、PNG 大小 |
| 默认样例缺失 | 截图数量不足 | 样例名查找失败即退出 | projects 列表输出 |
| 页面 API 返回错误 | 截图错误页 | page console/pageerror 输出到脚本日志 | puppeteer console 和 HTTP 失败 |

## 8. 回滚方案

### 8.1 回滚条件

- 脚本无法稳定运行，或截图产物不符合 release 证据要求。

### 8.2 回滚步骤

1. 删除 `scripts/snapshot-samples.sh`、`scripts/snapshot-samples.mjs`、`scripts/package.json`、`scripts/package-lock.json`。
2. 删除 `docs/release/v1.3.1-screenshots/`。
3. 删除或标记本任务交付文档为未闭环。

### 8.3 回滚影响

- 只影响新增截图自动化能力，不影响应用运行。

## 9. 验证方案

### 9.1 构建验证

- 运行 `bash scripts/snapshot-samples.sh`，触发 scripts 目录依赖安装并执行 Node 脚本。

### 9.2 测试验证

- 统计输出目录 PNG 数量必须为 8。
- 每张 PNG 文件大小必须大于 30KB。

### 9.3 冒烟验证

- spot check 至少 2 张图谱的 `.react-flow__node` 数量大于 0。
- 脚本输出每个图谱页面节点数量，作为症状级验证证据。

### 9.4 监控观察点

- 页面 console error。
- pageerror。
- 截图文件大小。
- React Flow DOM 节点数量。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 只新增 `scripts/` 截图脚本、release PNG 和任务文档。
- 需补充事项: 实施后实际运行并将验证结果写入 `04-verification.md` 和 `05-delivery.md`。
