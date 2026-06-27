# 03 方案设计

## 文档信息

- Task ID: 202606261341-hf-frontend-rebuild-design
- 需求标题: HF 新前端 v1 设计定稿
- 日期: 2026-06-26
- 负责人: Codex

## 1. 设计目标

- 用 HF 视觉语言重建新前端的信息架构。
- 明确 v1 功能边界与负向范围。
- 给后续 goal 实施提供单一设计契约。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 按旧前端路由全量复刻 | 功能遗漏少 | 继承旧 IA 和旧 UI 污染，包含废弃 Studio/Tack | 否 |
| B | 按 HF 业务骨架复刻 models/datasets/spaces | 看起来像 HF | 与 Code Scalpel 领域模型冲突 | 否 |
| C | 借 HF 皮，骨架按 Code Scalpel 领域模型重做 | 视觉对齐且业务自洽 | 需要重新定 IA 和大量页面 | 是 |

## 3. 最终方案

采用方案 C。最终契约见 `docs/design/hf-frontend-rebuild-v1.md`。

核心决策：

- 一级导航为 Codesets、Documents、Diagrams、Skills、Market、Workbench、Tasks。
- Settings 放入用户菜单，承载旧 Tack 的运行配置能力。
- Codeset 顶层能力统一为 Overview、Files、Space、Graph Intelligence、Analysis、QA、Agent、Lexicon、Profile、Runs & Artifacts。
- Graph Intelligence 仅含 Explorer、Catalog、Query、Insights，禁止图谱可视化。
- Market v1 为只读画廊 + 详情预览。
- 搜索 v1 为分区搜索/fan-out 分组，不做统一 ranked index。
- Git URL 不进创建 UI；v1 只支持 ZIP 上传可分析链路。

## 4. 实施切片

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新前端工程骨架与 HF design system | AFK | — | US-1 | build + 首页截图 |
| S-2 | Auth、Shell、一级导航、Settings 入口 | AFK | S-1 | US-1/US-4 | 登录后导航与路由冒烟 |
| S-3 | Codesets 列表、创建、Overview、ZIP 上传链路 | AFK | S-2 | US-2 | 创建项目、上传 ZIP、触发分析 |
| S-4 | Codeset detail shell 与 Files/Space | AFK | S-3 | US-2 | 文件树、内容读取、Space 保存 |
| S-5 | Graph Intelligence 表格/文本套件 | AFK | S-3 | US-2 | Explorer/Catalog/Query/Insights 无可视化画布 |
| S-6 | Analysis、QA、Agent、Lexicon、Profile、Runs/Artifacts | AFK | S-3 | US-2 | 各路由 API 冒烟和 SSE 验证 |
| S-7 | Documents/Diagrams/Skills/Market/Workbench/Tasks | AFK | S-2 | US-1/US-3 | 列表、详情、只读 Market、任务页冒烟 |
| S-8 | 全站回归与部署联调 | HITL | S-1..S-7 | 全部 | 前后端一起启动，主要工作流截图与日志验证 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 文档 | 新增 v1 设计契约 | `docs/design/hf-frontend-rebuild-v1.md` |
| 词表 | 更新 Studio/Tack/v1 范围边界 | `CONTEXT.md` |
| 前端 | 后续 goal 从空仓实现 | 本任务不改前端代码 |

## 6. 接口 / 数据结构 / 配置变更

- 本任务不变更接口、数据结构或配置。
- 后续前端实现复用现有 `/api/v1` 后端接口。

## 7. 兼容性影响

- 不保留 `/studio` 新前端兼容入口。
- 不保留独立 `/codesets/[id]/upload` 页面。
- 不保留 `/workbench/code` 占位入口。
- 删除旧 UI 兼容不是回归，属于已定产品语言收敛。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| v1 无图谱可视化影响展示冲击力 | 简历项目视觉亮点下降 | 首页与 Codeset 详情突出真实分析、QA、Artifacts；Phase 2 再做 map/cards | 用户验收反馈 |
| 页面范围过大 | 实施周期长 | 按垂直切片，每片可运行可验收 | build/test/e2e 进度 |
| Market 只读显得弱 | 入口价值不足 | 文案明确社区浏览，避免承诺 Market 内 Fork / Reference 借用 workflow | Market 点击率和用户反馈 |

## 9. 回滚方案

本任务为文档定稿，无运行时回滚。若后续实施发现范围错误，回滚到上一版设计文档并重新 grill。

## 10. 验证方案

- Claude Code 三轮 review / rebuttal。
- 本地代码事实核验：后端路由、旧前端路由、HF 设计文档。
- 后续 goal 实施时执行 build、lint、单测、Playwright 截图和前后端联调。

## 11. 设计结论

- 设计可进入实施。
- 实施必须遵守 `docs/design/hf-frontend-rebuild-v1.md`。
