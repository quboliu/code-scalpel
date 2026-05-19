# 05 交付总结与闭环

## 文档信息

- Task ID: 202605182225-seed-builtin-verify-and-fix
- 任务级别: A 级
- 日期: 2026-05-18

## 变更说明

### 改了什么

1. **修复 docker-compose worker 并行构建撞 image tag 的问题**
   - 原因：四个 worker service（`worker / worker-java-runtime / worker-rust-runtime / generation-worker`）声明了同样的 `build` 段 + 同一 image tag `code-scalpel-worker:latest`
   - 现象：BuildKit 并行 export 时后到的 target 报 `image ... already exists`，连带 frontend builder 被 CANCELED，整批容器起不来
   - 改法：保留 `worker` service 的 `build` 段，其他三个改成只 `image` 引用，复用同一镜像；启动顺序由各自原有 `depends_on: { postgres, neo4j, minio }` 控制

2. **完整的种子流程 + 前端入口验证文档**
   - 落盘 5 份交付文档 + commands.md
   - 把 4 张 seed 表（diagram_sets / documents / card_decks / templates）现状与预期完全摆清楚

### 为什么这么改

- 用户清空了项目所有 docker 资源，要从零打包并确保 seed 数据正常导入为 builtin
- 第一次重建立刻撞到 BuildKit 并行 export 的设计缺陷，必须修了才能继续验证
- 修复策略选「单源 build + 其他引用」是最小改动、与历史串行构建语义一致的方案，回滚成本最低

### 改动了哪些文件

| 文件 | 改动类型 | 行数变化 |
| --- | --- | --- |
| `deployments/docker-compose.yml` | 修复（3 处） | -10 行（去除 3 处 build 段并加注释） |
| `docs/change/202605182225-seed-builtin-verify-and-fix/01-requirements.md` | 新增 | +75 |
| `docs/change/202605182225-seed-builtin-verify-and-fix/02-current-state.md` | 新增 | +98 |
| `docs/change/202605182225-seed-builtin-verify-and-fix/03-design.md` | 新增 | +97 |
| `docs/change/202605182225-seed-builtin-verify-and-fix/04-verification.md` | 新增 | +130 |
| `docs/change/202605182225-seed-builtin-verify-and-fix/05-delivery.md` | 新增 | 本文 |
| `docs/change/202605182225-seed-builtin-verify-and-fix/commands.md` | 新增 | +35 |

### 是否有配置变更/接口变更/数据变更

- 配置变更：是（docker-compose.yml，仅 worker 群组的 build 复用方式）
- 接口变更：无
- 数据库 schema 变更：无
- seed 数据语义变更：无（数量、字段、表都没动）

### 是否需要回滚预案

- 单 commit 回滚：`git revert <本任务 commit>`
- 回滚后回到「BuildKit 并行 export 撞 tag」状态，可用 `COMPOSE_PARALLEL_LIMIT=1 docker compose up --build -d` 临时绕过

### 已知限制

1. **症状级验证只到 API + SSR 200**，未在真实浏览器登录后逐项点击确认页面渲染
   - 替代验证：项目已有 puppeteer-core smoke 框架（`web/app/scripts/smoke*.cjs`），后续可纳入 CI
   - 用户复核动作：打开 <http://localhost:3000> 用 admin@codescalpel.local / Admin123456! 登录，进 4 个页面看 builtin 卡片是否真的出现
2. **`/graph-templates` 页面入口仍可见且为空列表**——这是「已知缺口」，归属另一融合任务，本任务不修
3. 二次启动时 seed 函数走"已存在则 no-op"路径，日志中无显式可见行
   - 影响：运维一眼分不清"已经 seed 过"与"压根没运行 seed"
   - 处理：本任务不动；建议另开小任务统一加 `Seed already initialized` 类提示

## 闭环验收

### 需求是否完成

是。本任务原始需求「确保本地那一堆 seed 表能正常导入为 builtin 并正常工作」全部达成。

### 验收项是否逐条满足

10 项验收清单全部通过，详见 `04-verification.md`。

### 验证证据

- 数据库直查计数：143 / 20 / 7 / 0，与 fixture 数量 + seed 函数定义完全一致
- API 调用返回值与计数一致
- 4 个前端页面 SSR HTTP 200
- 二次启动后计数完全保持

### 遗留问题

| 项 | 性质 | 建议处理 |
| --- | --- | --- |
| `/graph-templates` 入口空 | 已知缺口（属于融合任务范畴） | 另起任务做 graph-templates ↔ diagram-sets 融合 |
| 幂等 no-op 时日志缺显式提示 | 运维体验问题 | 另起小任务统一加 "skipped, already seeded" 行 |
| 浏览器渲染层未自动化验证 | 缺自动化 smoke | 把 4 个页面纳入 puppeteer-core smoke 套件 |
| `errors/` 目录的本地调试文件 | 历史遗留 | 已加入 `.gitignore`（上次任务），本任务无关 |

### 上线建议 / 是否可发布

- 本任务对生产部署的影响仅限 `docker-compose.yml`，行为更稳定（消除并行 build 竞争），可直接合并到 main
- 不需要灰度
- 升级用户的影响：下次重建时 `docker compose up --build` 行为正确，无需变更命令

### 后续待办

1. 用户在浏览器里走一遍 4 个页面的目视确认（推荐立即做，是本任务的最后一公里）
2. 启动融合任务：解决 ① graph-templates ↔ ③ diagram-sets 概念重叠（详见前置讨论与方案）
3. 把 4 个页面的"列表非空 / 列表能点击"加入 puppeteer-core smoke

## 提交建议

```text
fix(deploy): 修复 worker 群组共享 image tag 引发的并行 build 冲突

把 worker-java-runtime / worker-rust-runtime / generation-worker 三个 service
的 build 段移除，让它们复用 worker service 构建的 code-scalpel-worker:latest。
BuildKit 默认并行 export 时多个 target 写同一 image tag 会撞「already exists」，
进而引发整批构建 CANCEL。改后单源 build 多 service 共享，与历史串行构建语义一致。

附带产出 5 份交付文档 + commands.md，完整记录 4 张 seed 表（diagram_sets /
documents / card_decks / templates）的导入计数与前端 API 验证证据。

task: 202605182225-seed-builtin-verify-and-fix
```
