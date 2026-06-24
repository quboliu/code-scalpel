# 交付总结与闭环

## 文档信息

- Task ID: 202605250150-readme-v1.1-rewrite
- 日期: 2026-05-25
- 任务级别: A
- 关联版本: v1.0 → v1.1（文档主跨度，无产品代码变更）

## 变更说明

### 改了什么

把 README.md 与 docs/access-pages.md 从 v1.0 早期状态全面对齐到当前真实
产品形态（多模块平台 + codesets 命名 + 56 个真实页面 + 21 个 compose 服务），
并新增路由漂移检测脚本，作为下一步防止再漂移的护栏。

### 为什么这么改

v1.0 发布闭环时发现：

- README 仍把项目定位为"语义代码知识图谱 + ZIP 分析"，没反映 Space / Draw V3 /
  Skills / Tack / Agent / Tasks / Workbench 等已交付模块
- 页面路径从 `/projects/*` 全部迁到 `/codesets/[id]/*`，README 仍写老路径
- `/observability` 已删除、`/codesets/[id]/upload` 已 redirect，文档没标
- docs/access-pages.md 同步过时
- 7 个 graph-db / 3 个 templates 类页面实际是 redirect，但 README 链接到的
  下游文档误标为 alive
- 缺路由漂移护栏，文档与代码再次漂移只能靠人工巡检发现

新人按现有文档上手会被引导到不存在或已 redirect 的路径，影响 v1.0 实际可用性。

### 改动的文件

| 文件 | 变更 |
| --- | --- |
| `README.md` | 整篇重写：模块速览 + 10 分钟 Quickstart + 架构与依赖服务 + codeset/project 术语映射 + 入口指南 + 配置（含 LLM 降级说明） + 本地开发 + 进一步阅读。8 节，删掉旧的承接关系、过时时序图、错误页面表、夸大 CLI 描述 |
| `docs/access-pages.md` | 整篇重写：按 alive / redirect / deleted 状态分类的 7 张表格（公共 / Code / Diagrams / Workbench / Skills+Tack / Tasks / Assistant 等 / 历史回溯），补 generation-worker 9094 端点、Hocuspocus WS |
| `scripts/check-routes-drift.sh`（新增） | bash 脚本，diff `find page.tsx` 列表 vs access-pages 表格 URL，报告 code-only / doc-only / deleted-still-present 三种漂移；本地可执行，无运行时依赖 |
| `TODO` | 删掉第 3-8 项（v1.1 已处理） |
| `tasks/202605250150-readme-v1.1-rewrite/` | 01-05 + commands.md |

无产品代码改动、无配置变更、无 schema 改动、无服务重启需求。

### 协作说明

设计阶段（Claude）→ codex 复审找出 7 项我漏掉 + 修正 2 项措辞 →
整合后实施（Claude） → codex 终审找出 6 个事实错误 → 全部确认并修复 →
再次校验通过。

两轮 codex 复审是关键护栏：第一轮拦下方案完整性问题，第二轮拦下事实
错误（特别是 Quickstart 引用不存在的 ZIP 这种发布阻塞项）。

## 闭环验收

### 验收逐条结果

| 编号 | 验收项 | 结果 |
| --- | --- | --- |
| VC1 | README 提到的每个页面/服务/API 都在代码侧 | ✅ |
| VC2 | access-pages 列出的所有路径对应真实 page.tsx | ✅（路由漂移脚本 0 mismatch） |
| VC3 | Quickstart 命令引用真实文件 | ✅（example/gin-v1.10.0.zip 存在） |
| VC4 | codex 终审通过 | ✅（首轮 6 个错误全部已修） |
| VC5 | 旧小修保留 | ✅（无 self-ref / 无 literal `\n` / 编号连续） |

### 已知遗留

- 路由漂移脚本不区分 alive vs redirect 内容（详 04-verification.md 5.1）
- 脚本未接入 CI，本地执行
- API 模块清单仍手抄，需 v1.2 考虑 OpenAPI 自动化
- README 与 access-pages 仍有信息重叠（codeset 子页面列表），未来可考虑
  README 完全移除明细，全部交由 access-pages

均不影响 v1.1 发布。

### 上线建议 / 是否可发布

可发布。建议合并到 main 后：

1. 不需要 docker 重建（纯文档 + 脚本）
2. 可选打 v1.1 tag（与 v1.0 标记 README 重大重写）
3. 路由漂移脚本可作为 PR 模板的 checklist 项推荐给团队

### 后续待办（v1.2）

1. 路由漂移脚本扫 `redirect(` / `router.replace(` 自动判断 alive vs redirect
   状态，比对文档状态列
2. 把 `scripts/check-routes-drift.sh` 接入 CI（PR 触发）
3. API 路由清单自动化：从 `pkg/api/router.go` 反推
4. 考虑用 Next.js 的 `route.ts` / parallel route 时，更新脚本规范化逻辑
