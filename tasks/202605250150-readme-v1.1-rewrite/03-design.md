# 方案设计

## 文档信息

- Task ID: 202605250150-readme-v1.1-rewrite
- 需求标题: README v1.1 重写 + 路由漂移检测
- 日期: 2026-05-25
- 负责人: Claude（设计 + 实施） → Codex（终审）

## 1. 设计目标

让 v1.1 后的文档满足三件事：

1. **准确**：每条页面/API/服务在代码侧都能找到对应实现
2. **不再容易漂移**：模块级入口为主，详细清单只在 access-pages.md 维护一份
3. **可机器校验**：路由漂移有脚本，不靠人工巡检

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 重写 README + access-pages + 加 Quickstart + 加路由漂移脚本 | 用户激进版选项；一次到位防再漂移 | 工作量较大 | ✅ |
| B | 只补几个新模块章节进现有 README | 工作量小 | 旧路径/术语错乱依然存在，不解决根本 | ❌ |
| C | 把 README 砍到最简，全部细节移到 docs/ 各专题文档 | 最少手抄 | docs/ 下需要新建 5+ 文档，超出 v1.1 范围 | ❌ |

采用方案 A。

## 3. 最终方案

### 3.1 README.md 新结构

```text
# Code Scalpel

[一段定位：一句话定位 + 适用场景 + 核心模块概览]

## 1) 模块速览
[6 张小卡片或 6 段：Code | Diagrams | Skills/Tack | Tasks | Workbench |
 Agent/Space —— 各自一句话 + 入口 URL + 详细文档链接]

## 2) 10 分钟 Quickstart
[5-6 步可执行命令：clone → docker compose up → 登录 → 上传示例 ZIP →
 看图谱 / Space / Draw 各一次]

## 3) 架构与依赖服务
[更新后的组件清单 + 关键 compose 服务作用，含 Redis/Hocuspocus/generation-
 worker/PlantUML/D2/Mermaid renderer]

## 4) 术语与命名
[一段话讲清 codeset = project（前端 codeset，后端 project），便于读 API 时
 不被误导；UI 侧统一称 "codeset"]

## 5) 页面、API、CLI 入口
[每个分类给一句话总结 + 链到 docs/access-pages.md 详细表 + 源码位置]
- 页面入口：详见 docs/access-pages.md
- API：模块级清单 + pkg/api/router.go 源码定位
- CLI：明示"仅覆盖 auth/projects/jobs 等代码分析主链路，其余模块用 Web"

## 6) 配置（S3 / MinIO / LLM）
[保留旧 .env 示例 + 补 LLM/Embedding 关键变量与"未配置时降级哪些功能"]

## 7) 本地开发与构建
[npm / docker compose / make 命令]

## 8) 进一步阅读
- 完整页面/服务清单：docs/access-pages.md
- CLI 详细命令：docs/cli.md
- 项目工作流约定：CLAUDE.md
- 任务级文档：tasks/<task-id>/
```

不再含完整 mermaid sequence diagram（推后到 Code 模块专题文档），但保留一段
ASCII 流程图给"代码分析"主线。

### 3.2 docs/access-pages.md 新结构

按状态 + 模块组织，状态列让旧路径也能显示"已 redirect / 已删除"：

```markdown
| 页面 | 完整地址 | 状态 | 需登录 | 作用 |
```

状态枚举：
- `alive` 正常使用
- `redirect → <path>` 永久重定向
- `deleted` 已删除（保留行用于历史回溯）

分组：
1. 公共：`/`、`/login`、`/register`
2. Code（Codeset）：`/codesets`、`/codesets/[id]` + 14 个子路由
3. Diagrams：`/diagram-sets`、`/diagram-sets/[id]`、`/doc-collections`、
   `/doc-collections/[documentId]`
4. Skills / Tack：`/skills`、`/tack/*`（6 项）
5. Tasks：`/tasks/*`（7 项）
6. Workbench：`/workbench`、`/workbench/code|doc|draw`
7. Assistant / Analysis Templates / Graph Templates / Graph-DB
8. 已 redirect / 已删除（保留历史）

Worker 诊断端点 + 基础设施控制台保留原有结构，补 generation-worker 9094。

### 3.3 路由漂移检测脚本（`scripts/check-routes-drift.sh`）

技术选型：bash + grep/awk 即可，不引入 node 依赖。

逻辑：

```bash
#!/usr/bin/env bash
# 输出三段：
# 1) 代码侧路由列表（page.tsx 实际存在的）
# 2) 文档侧路由列表（access-pages.md 表格里非 deleted 行的 URL）
# 3) 两边的差集（代码有/文档没 + 文档有/代码没）
# Exit code: 0 if 0 mismatch, 1 if any mismatch
```

输出格式：

```
=== Routes in code but not in docs ===
/codesets/[id]/some-new-page

=== Routes in docs but not in code ===
/old/removed

=== Summary ===
code routes: 56
docs routes: 56 (excluding deleted)
mismatch: 0
```

实现要点：
- 代码侧：`find web/app/src/app -name 'page.tsx'` → 提取路径 → 规范化
  （去掉 `(group)` 段、把 `[param]` 标准化）
- 文档侧：从 `docs/access-pages.md` grep 表格行，提取 URL 路径段，过滤掉状态
  为 `deleted` 的行
- diff 用 `comm -23` / `comm -13` 双向对比

忽略列表机制（避免噪声）：脚本顶部一个数组定义"已知不入文档的路由"
（如纯重定向的 `/codesets/[id]/upload` 我们文档里会标 `redirect →`，
不忽略；真正不该出现在文档的内部测试页才进忽略列表）。

### 3.4 Quickstart 内容设计

5 步，每步一行命令 + 一句话期望：

```text
1. 克隆 + 启动栈
   git clone ... && cd code-scalpel
   docker compose -f deployments/docker-compose.yml up -d
   等待 frontend 健康（~30s）

2. 打开 http://localhost:3000 → 登录 admin@codescalpel.local / Admin123456!

3. 体验 Code 模块：
   - 进入 /codesets/new 创建项目
   - 在概览页弹出的上传弹窗里选 example/sample_project/ 的 ZIP
   - 点 "Run Analysis"，看 /codesets/[id]/graph 出图

4. 体验 Space 模块：
   - 进入 /codesets/[id]/space
   - 用 Live 模式编辑 markdown，看大纲实时联动

5. 体验 Draw 模块：
   - /workbench/draw 选 mermaid，描述一段图，看渲染
```

### 3.5 选择理由

- README 重写主体已经是用户决定（"激进版"）
- access-pages.md 必须同步，否则 README 链过去仍然是错的
- 路由漂移脚本是 codex 元建议，是防再次过时的最关键护栏
- Quickstart 是新手友好的，比读架构图快得多

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 文档 | `README.md` | 重写 |
| 文档 | `docs/access-pages.md` | 重写（按 alive/redirect/deleted 分类） |
| 代码 | `scripts/check-routes-drift.sh` | 新增可执行 bash 脚本 |
| 维护 | `TODO` | 删掉第 3-8 项（v1.1 已处理） |
| 文档 | `tasks/202605250150-readme-v1.1-rewrite/` | 01-05 + commands.md |

不动：CLI 源码、page.tsx 源码、CLAUDE.md、其他 docs/ 文档、产品代码。

## 5. 接口/数据结构/配置变更

无外部接口、无 schema、无配置变更。新增 1 个 shell 脚本（无依赖）。

## 6. 兼容性影响

- 旧 README 内引用的页面地址（如 `/projects`）虽然在文档里没了，但浏览器
  访问会被 next 自动 404 —— 这是已存在状态，README 修改不引入新问题
- 用户书签若指向 `/codesets/[id]/upload` 仍会 redirect 到概览页（已存在）
- 路由漂移脚本只是 _检测_，不修改任何文件

## 7. 回滚方案

git revert 单个 commit 即可。无 schema/服务重启依赖。

## 8. 验证方案

详见 04-verification.md。要求覆盖：
1. 路由漂移脚本本地跑通且报告 0 mismatch
2. grep 抽样：README/access-pages 提到的页面/服务/API 在代码侧有对应实现
3. 内部链接（README 链 access-pages、CLAUDE.md 等）路径有效
4. codex 终审报告无 critical 遗漏
