# 02 - 现状分析

- Task ID: 202605232309-rename-agent-workbench-to-tack
- 日期：2026-05-23

## 一、当前路由结构

```text
web/app/src/app/(dashboard)/agent-workbench/
├── layout.tsx              （Tab 容器；含 6 条 href + 1 个标题 i18n）
├── page.tsx                （Overview 总览；含 5 个子页卡片 href + 5 个 title i18n）
├── tools/page.tsx          （工具目录；用 8 个 workbench.tools.* 键）
├── skills/page.tsx         （技能中心；用 workbench.skills.* 键）
├── workflows/page.tsx      （工作流中心；用 workbench.workflows.* 键）
├── memory/page.tsx         （记忆中心；用 4 个 workbench.memory.* 键）
└── llm/page.tsx            （LLM 配置；用 5 个 workbench.llm.* 键）
```

## 二、对外引用面

### 2.1 路由 href 引用

| 文件 | 行号 | 字符串 |
|---|---|---|
| `web/app/src/app/page.tsx` | 45 | `href: '/agent-workbench'` |
| `web/app/src/app/page.tsx` | 71 | `href="/agent-workbench"` |
| `web/app/src/components/layout/top-navbar.tsx` | 50 | `href: '/agent-workbench'` |
| 模块内部（layout/page） | 多 | `'/agent-workbench/{tools,skills,workflows,memory,llm}'` |

### 2.2 i18n 键引用

模块外引用：
- `web/app/src/app/page.tsx` 用 `t('home.module.agent.title')`、`t('home.module.agent.desc')`、`t('home.nav.agent')`
- `web/app/src/components/layout/top-navbar.tsx` 用 `t('layout.agentWorkbench')`

模块内引用：`agent-workbench/**/*.tsx` 用 `t('workbench.*')`（约 28 处）

## 三、i18n 文件全集（web/app/src/lib/i18n.tsx）

### 3.1 需改名的键 — 共 39 处（en + zh 各 1 份，部分键值也要改）

| 当前键 | 新键 | 当前值 (en/zh) | 新值 (en/zh) |
|---|---|---|---|
| `layout.agentWorkbench` | `layout.tack` | `Agents` / `Agents` | `Tack` / `Tack` |
| `home.nav.agent` | `home.nav.tack` | `Agents` / `Agents` | `Tack` / `Tack` |
| `home.module.agent.title` | `home.module.tack.title` | `Agents` / `Agents` | `Tack` / `Tack` |
| `home.module.agent.desc` | `home.module.tack.desc` | （原 desc 保留） | 不变 |
| `workbench.subtitle` | `tack.subtitle` | （原值保留） | 不变 |
| `workbench.tabOverview` | `tack.tabOverview` | （原值保留） | 不变 |
| `workbench.tabTools` | `tack.tabTools` | （原值保留） | 不变 |
| `workbench.tabSkills` | `tack.tabSkills` | （原值保留） | 不变 |
| `workbench.tabWorkflows` | `tack.tabWorkflows` | （原值保留） | 不变 |
| `workbench.tabMemory` | `tack.tabMemory` | （原值保留） | 不变 |
| `workbench.tabLLM` | `tack.tabLLM` | （原值保留） | 不变 |
| `workbench.tools.*` (9 项) | `tack.tools.*` | 同 | 不变 |
| `workbench.skills.*` (3 项) | `tack.skills.*` | 同 | 不变 |
| `workbench.workflows.*` (3 项) | `tack.workflows.*` | 同 | 不变 |
| `workbench.memory.*` (5 项) | `tack.memory.*` | 同 | 不变 |
| `workbench.llm.*` (5 项) | `tack.llm.*` | 同 | 不变 |

总计：4 个 `*.agent*` 键 + 33 个 `workbench.*` 键 = 37 键 × 2 (en/zh) = 74 处 i18n 行替换。
其中 6 处需要值改（`Agents` → `Tack`）。

### 3.2 不动的键
- 其他 `layout.*` / `home.*` 键（无关）
- 模块外其他 i18n 键

## 四、被本任务影响的文件清单（共 8 个源文件）

| 文件 | 改动类型 |
|---|---|
| `web/app/src/app/(dashboard)/agent-workbench/` → `tack/` | 目录重命名（git mv） |
| `tack/layout.tsx` | 6 href + 1 subtitle + 7 tab i18n |
| `tack/page.tsx` | 5 href + 5 tab i18n |
| `tack/tools/page.tsx` | 8 处 i18n 键 |
| `tack/skills/page.tsx` | 若干 i18n 键 |
| `tack/workflows/page.tsx` | 若干 i18n 键 |
| `tack/memory/page.tsx` | 4 处 i18n 键 |
| `tack/llm/page.tsx` | 5 处 i18n 键 |
| `web/app/src/app/page.tsx` | 2 href + 3 i18n |
| `web/app/src/components/layout/top-navbar.tsx` | 1 href + 1 i18n |
| `web/app/src/lib/i18n.tsx` | 74 行键替换（en+zh） + 6 行 "Agents" → "Tack" |

## 五、调用链与时序

UI 渲染链路：
```
top-navbar (sidebar) ──▶ /tack（旧 /agent-workbench）
首页卡片 ──▶ /tack
/tack/page.tsx (Overview) ──▶ /tack/{tools,skills,workflows,memory,llm}
/tack/layout.tsx (Tab Nav) ──▶ /tack/{...}
```

后端无变化。前端无新依赖。

## 六、已知问题与风险

- 历史 docs/change/* 文档中的 `/agent-workbench` 字面引用属于历史快照，不予改动。
- 无测试覆盖此路由（grep `__tests__` 无命中），故"测试不挂"主要依赖 `tsc` + 部署冒烟。
