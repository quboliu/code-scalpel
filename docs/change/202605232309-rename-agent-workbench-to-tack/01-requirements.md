# 01 - 需求分析

- Task ID: 202605232309-rename-agent-workbench-to-tack
- 日期：2026-05-23
- 任务级别：A 级（路由 + i18n 键改名，跨多文件机械重构）

## 一、需求背景

当前 `/agent-workbench` 路由承担 Agent 能力配置（工具/技能/工作流/记忆/LLM 配置）。
即将启动的下一任务（task `202605232304-draw-to-workbench-redesign`）要把 `/draw`
重构为 `/workbench` 模块下的子模块，未来还会扩展 doc-generation、code-generation 等子模块。

为避免 `agent-workbench` 与即将出现的 `workbench` 模块语义混淆，需要先把
`agent-workbench` 改名脱钩，腾出 `workbench` 命名空间。

## 二、目标

- 把 `/agent-workbench` 路由完整改名为 `/tack`
- 把侧边栏 / 顶部导航 / 首页卡片中此模块的显示标签从 "Agents" 改为 "Tack"
- 把所有 `workbench.*` i18n 键改为 `tack.*` 命名空间
- 把 `layout.agentWorkbench`、`home.nav.agent`、`home.module.agent.*` 三类键改为 `*.tack*`
- 业务功能保持不变：工具/技能/工作流/记忆/LLM 配置 5 个 Tab 行为不动

## 三、非目标

- 不动 `/agent-workbench` 内部 Tab 的业务实现
- 不改后端接口 / 数据库 / 业务实体（agent 概念在后端域仍保留）
- 不做老路由 `/agent-workbench` → `/tack` 的 301 redirect（用户决断硬切）
- 不改历史 `docs/change/` 内已闭环任务文档中的 `agent-workbench` 字面引用

## 四、输入

- 当前路由：`web/app/src/app/(dashboard)/agent-workbench/`
- 当前 i18n 键命名空间：`workbench.*`、`layout.agentWorkbench`、`home.{nav,module}.agent*`

## 五、输出

- 新路由：`web/app/src/app/(dashboard)/tack/`
- 新 i18n 键命名空间：`tack.*`、`layout.tack`、`home.{nav,module}.tack*`
- 显示标签：导航 / 首页卡片均改为 "Tack"
- 工具描述文案：内容不变（仍描述 agent 能力配置）

## 六、影响范围

- 源文件：7 个（含 i18n 文件）
- i18n 键：约 36 个（33 个 `workbench.*` + 3 个 `*.agent*`）
- 路由 URL：5 条（/agent-workbench 及 4 个子路由）
- 数据：无
- 后端：无

## 七、约束条件

- 历史 `docs/change/` 任务目录的字面引用**不动**（属于历史快照）
- 业务功能行为不变
- TypeScript 编译必须通过
- 现有单测必须不挂

## 八、风险点

- 旧书签 / 旧链接 `/agent-workbench` 将 404（用户已接受）
- 未覆盖到的字符串遗留会导致 `t()` 渲染键名（防：grep 自动检查无残留）
- i18n 键替换面广（36 处），机械错误风险（防：替换后 grep + tsc 验）

## 九、验收标准

| AC | 项 | 评定方式 |
|---|---|---|
| AC1 | `/agent-workbench` 及所有子路由不再存在 | `find` 检验目录已 mv |
| AC2 | `/tack`、`/tack/{tools,skills,workflows,memory,llm}` 路由可用 | 浏览器 HTTP 200 |
| AC3 | 顶部导航、首页卡片、子页 Tab 显示 "Tack"（中英文一致） | 浏览器实测 |
| AC4 | 源码全仓库无 `workbench.*` 键、无 `/agent-workbench` 路径残留（docs/change 历史除外） | `grep -rIn` 检验 |
| AC5 | `npx tsc --noEmit` 通过 | CLI |
| AC6 | `npx vitest run` 现有测试不挂 | CLI |
| AC7 | docker build + curl 200 | CLI |
| AC8 | 业务功能不回归（5 个 Tab 数据正常加载） | 浏览器实测 |
