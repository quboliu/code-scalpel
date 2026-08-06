# 03 方案设计

## 1. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 直接扩展 `.agents/skills/frontend-verify/verify.cjs` | 复用度高 | dev-time skill 文件不是产品脚本入口，易污染工具资产 | 不采用 |
| B | 新增 `scripts/verify-ua-cards-parity.cjs`，复用 frontend-verify harness | 仓库入口清晰，凭证纪律复用，变更范围小 | 依赖 `.agents` harness 存在 | 采用 |
| C | 写 Vitest/jsdom 单测替代 live smoke | 本地稳定 | 不是真实 endpoint，不能满足 live 症状级要求 | 不采用 |

## 2. 最终方案

新增 `scripts/verify-ua-cards-parity.cjs`：

- CommonJS CLI，支持 `--help`、`--dry-run`。
- 正常运行时读取 `CS_BASE_URL`、`CS_API_URL`、`CS_EMAIL`、`CS_PASSWORD`、可选 `CS_CODESET_ID`；兼容 `CS_TOKEN`、`CS_CHROMIUM`、`CS_VIEWPORT`。
- 参考 `.agents/skills/frontend-verify/verify.cjs` 的真实 endpoint、localStorage 登录态注入和 console error 收集思路；脚本不直接 import 该 dev-time harness，避免 `--help`/`--dry-run` 阶段加载 Puppeteer，也避免 harness 额外输出破坏本脚本的 JSON 摘要。
- 若未提供 `CS_CODESET_ID`，从 API 尝试发现第一个可用 codeset；失败时给出设置 `CS_CODESET_ID` 的明确错误。
- 每个检查项用 `runCheck(name, fn)` 捕获状态、耗时、原因和附加指标；最后输出 JSON 摘要。
- 敏感输出脱敏：不打印 `CS_PASSWORD`、`CS_TOKEN`，错误消息也做基础 token/password 清洗。

## 3. 实施切片（垂直切片/AFK·HITL）

1. 文档切片: 创建任务目录与 01-05、commands.md。
2. CLI 骨架切片: 新增脚本，完成 env 解析、`--help`、`--dry-run`、摘要输出。
3. Live 检查切片: 加入导航、canvas、按钮、Files、Knowledge、Learn、Filter panel 检查。
4. 说明切片: 新增或补充轻量 README，说明环境变量和运行方式。
5. 验证切片: 执行 `--help`/`--dry-run`；如 live 凭证可用则执行真实 smoke；记录结果。
6. Git 切片: 检查 diff，commit，不 push。

## 4. 变更点

- 新增: `scripts/verify-ua-cards-parity.cjs`
- 可能新增: `scripts/README.md`
- 新增/更新: `agentic/tasks/202606191149-ua-cards-live-smoke/*`

## 5. 接口/数据结构变更

- 无公共接口变更。
- 无数据库结构变更。
- CLI 输出 JSON 摘要，字段包括 `ok`、`target`、`checks`、`consoleErrors`、`failures`。

## 6. 兼容性

- 新脚本不参与应用 runtime，不影响用户访问。
- 不新增强制 npm dependency；依赖现有 Puppeteer 安装方式。
- `--help` 与 `--dry-run` 可在无 live 服务时执行。

## 7. 回滚方案

- 删除新增脚本、说明和任务文档即可回滚；无数据迁移或配置回滚。

## 8. 验证方案

- 静态校验: `node --check scripts/verify-ua-cards-parity.cjs`
- CLI 校验: `node scripts/verify-ua-cards-parity.cjs --help`
- Dry-run 校验: `CS_BASE_URL=... CS_API_URL=... node scripts/verify-ua-cards-parity.cjs --dry-run`
- 如环境可用: 设置 `CS_BASE_URL`、`CS_API_URL`、`CS_EMAIL`、`CS_PASSWORD`、`CS_CODESET_ID` 后运行真实 smoke，观察 JSON 摘要和 non-zero 行为。

## 9. 结论

按方案 B 实施。该方案满足真实 endpoint、凭证不落盘、结构化摘要、变更范围受控和后续可复用要求。
