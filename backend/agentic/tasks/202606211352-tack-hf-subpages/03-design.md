# 03 方案设计

## 文档信息

- Task ID: 202606211352-tack-hf-subpages
- 需求标题: Tack 子页 HF 化展示层重构
- 日期: 2026-06-21
- 负责人: Codex

## 1. 设计目标

- 对齐 `docs/hf-design-system.md` 和 golden pages 的 shell、header、filter rail、card/list 密度。
- 展示层改造不触碰 API、数据结构、queryKey、mutation 语义。
- 每个子页保留可扫描的 section header、加载态、空态、错误/禁用状态。
- 页面内文案按 `locale` 分支完成 EN+ZH，不扩大修改全局 i18n 文件。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 每页就地复用 `hf/`，保留本地业务逻辑 | 改动范围小，最符合 presentation only | 有少量页面内重复 helper | 采用 |
| B | 抽一个 Tack 专用 shared component 层 | 重复更少 | 需要新抽象，风险大，可能超出范围 | 不采用 |
| C | 改全局 `hf/` 组件以支持更多 variants | 统一能力更强 | 可能影响 golden 页面和其他页面 | 默认不采用，除非必要且兼容 |

## 3. 最终方案

### 3.1 方案说明

- 每个子页加局部 `PageHeader`，标题、计数和描述按语言显示；父级 Tack layout 仍保留，不改。
- 有 faceted 过滤的页改为 `lg:grid lg:grid-cols-[220px_minmax(0,1fr)]`，左侧 `FilterRail`，移动端用折叠过滤块。
- 资产式内容使用 `AssetGrid + AssetCard`；需要展开的条目将 `AssetCard` 作为主卡，展开详情放在同一白底边框容器下半部。
- 非资产配置页使用紧凑的白底边框 dense rows/table-like sections，保持 HF 灰阶、黑色 primary、细边框。
- 加载态使用 `CardSkeleton` 或紧凑 skeleton；空态使用 `EmptyState`。
- 保留所有原有 state、query、mutation 和 toast；只替换 JSX 结构和类名。

### 3.2 选择理由

- 就地重构能最大限度降低功能回归风险。
- `FilterRail` 和 `AssetCard` 已覆盖大部分 Tack 子页信息架构。
- 页面内 helper 比跨页抽象更适合当前多页面但低复用的展示层改造。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Tools 子页 HF 化 | AFK | — | US-1, US-2, US-3 | 搜索/分类/展开参数/统计入口仍在 JSX 中 |
| S-2 | Skills/Workflows 子页 HF 化 | AFK | — | US-1, US-2, US-3 | namespace 过滤、展开工具集/步骤/prompt 仍在 |
| S-3 | Memory/Hooks 子页 HF 化 | AFK | — | US-1, US-2, US-3 | 搜索/过滤/升格/删除/启停仍在 |
| S-4 | LLM 子页 HF 化 | AFK | — | US-1, US-2, US-3 | provider/binding/tool route/flag 操作仍在 |
| S-5 | 文档与静态自查 | AFK | S-1~S-4 | US-4 | `git diff`、`rg` 检查范围；记录未运行 build |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Tack 子页 presentation JSX 与 Tailwind class | 只改目标六页 |
| 接口 | 无 | 不新增/修改 API |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不改部署脚本，不运行 docker/build/npm |
| 文档 | 任务文档 | 按仓库工作流落盘 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 100% 保留既有 API client 调用。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 页面 URL、数据请求、mutation 与 query invalidate 保持。
- 前端兼容: 仅替换显示结构和 className；React state 仍在同页内。
- 数据兼容: 无数据迁移。
- 部署兼容: 无部署改动。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 视觉改动导致操作入口变弱 | 用户找不到配置/变更按钮 | 保留按钮位置和可见 label，主操作用黑 primary | reviewer 截图检查 |
| 页面内 i18n 分支遗漏 | 英文 locale 出现中文 | 搜索硬编码文案并补分支 | `rg` 检查目标页中文残留是否合理 |
| 未跑 build | 类型错误延后发现 | 静态阅读 imports/props，保守使用现有组件 API | reviewer build |

## 9. 回滚方案

### 9.1 回滚条件

- reviewer build 出现无法快速修复的类型/运行错误。
- 截图验收发现功能入口缺失。

### 9.2 回滚步骤

1. 使用 git revert 或按文件回退本 task 涉及的六个页面和任务文档。
2. 重新部署原页面。
3. 针对失败页拆小切片重做。

### 9.3 回滚影响

- 只影响 Tack 子页展示层；不影响 API、数据、配置。

## 10. 验证方案

### 10.1 构建验证

- 用户明确禁止 `build/npm`，本任务不执行。

### 10.2 测试验证

- 不运行 npm/test。执行静态范围与 grep 检查。

### 10.3 冒烟验证

- 本地不启动服务，不做截图。由 reviewer 后续 build/deploy/screenshot。

### 10.4 监控观察点

- 页面 console error、React runtime error、按钮 mutation 是否成功、筛选/展开是否正常。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅六个目标页面 presentation layer 加任务文档。
- 需补充事项: 无。
