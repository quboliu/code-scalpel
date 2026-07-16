# commands.md — 202607161322-paradigm-entry-title-switch（frontend）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `pwd && rg --files ... && sed .../03-design.md` | 定位仓库、查找局部规范并读取设计 | `rg` 未找到根内 `AGENTS.md`，命令链提前退出；未读到设计 |
| 2 | `find .. -name AGENTS.md -print` + `sed -n ... 03-design.md` | 查找上级规范并完整读取唯一事实源 | 设计读取成功；`find` 遇到相邻数据目录权限拒绝，但找到 `../AGENTS.md` |
| 3 | 读取 `../AGENTS.md`、`git status --short`、检索 Flip/i18n/href 引用与相关文件 | 建立仓库纪律、基线状态与改动面 | 成功；基线仅任务目录为未跟踪，旧 Flip 共四类页面挂载 |
| 4 | `update_plan` | 建立审计、实施、测试、验收五步计划 | 成功 |
| 5 | 读取任务目录、旧 Flip/barrel/href、三个 toolbar 与空间页 | 核对像素结构和现有实现 | 成功 |
| 6 | 读取三类列表页、API 调用面、类型、`package.json` 与测试装配线索 | 确认挂载关系和验证命令 | 成功；输出较长被截断，后续改为精确读取 |
| 7 | 精确读取 projects/documents/diagrams/paradigms domain、类型、六语言键与测试样例 | 确认最轻计数请求和 mock 方式 | 部分成功；两个猜测的类型文件及测试 setup 路径不存在，命令退出码 2 |
| 8 | 精确查看六语言片段、图谱/文档挂载点、codesets 测试与 Next Link mock | 补齐被截断证据 | 成功；最终一个无命中 `rg` 令整体退出码 1 |
| 9 | 检索 Paradigm list fixture/schema、四个非英中语言键及旧 Flip 测试引用 | 确认测试数据形状和 i18n 条件删除 | 成功；`statParadigms` 仍被范式总列表引用，必须保留 |
| 10 | 读取生成 API schema、i18n provider 与既有 commands 账本位置 | 核验响应结构与命令记录约定 | 成功 |
| 11 | 读取既有任务的 `commands.md` | 对齐本仓记录格式 | 成功 |
| 12 | 检索 toolbar/page 测试覆盖与 TypeScript/ESLint 配置 | 确认需联动的测试面 | 成功 |
| 13 | `apply_patch` 新增本文件 | 按仓库规范落盘上述命令与工具调用 | 成功 |
| 14 | `apply_patch` 新增 `ParadigmViewTitle`、替换四处挂载、删除旧 Flip 与 `flipAria` | 按设计实施共享标题和删除清单 | 成功 |
| 15 | `apply_patch` 新增组件测试并补 codesets 集成测试 API mock | 覆盖 h1/Link/href、范式总数与无 `✦` | 成功 |
| 16 | `update_plan` | 将实施和测试步骤标记完成，进入验证 | 成功 |
| 17 | `git diff --check`、状态/diff/零引用检查 + 三个目标 Vitest 文件 | 快速审阅并验证新增组件、保留 href 测试和受影响集成测试 | 成功，3 文件 7/7 通过 |
| 18 | `write_stdin` | 等待并收取目标测试结果 | 成功 |
| 19 | `npx tsc --noEmit` | 执行完成判据 1 的独立类型检查 | 成功，零错误 |
| 20 | `write_stdin` | 等待并收取 TypeScript 结果 | 成功 |
| 21 | `apply_patch` | 整理 codeset 计数 ReactNode 的 JSX 缩排 | 成功，无行为变化 |
| 22 | `npm run check` | 执行完成判据 1 的 lint、typecheck、全量 Vitest | 成功；140 文件、710/710 测试通过，lint 仅输出仓库既有 warning |
| 23 | `write_stdin` ×4 | 分段等待并收取完整 check 输出 | 成功 |
| 24 | 完成判据审计脚本：两条原文 `grep -rn`、四处挂载、paradigms 红线、全路径状态、`git diff --check`、条件 i18n 引用 | 执行完成判据 2–4 静态自查 | 成功；两条 grep 均零命中，红线目录仅新增/删除/barrel 三项 |
| 25 | `git diff --stat` + 最终 tracked diff + 新文件/toolbar 精确读取 | 最后一轮逐文件 diff review | 成功；未发现越界或实例标签改名 |
| 26 | `apply_patch` 追加本记录 | 补齐实施与验证命令账本 | 成功 |
| 27 | `apply_patch` 追加最终账本项 | 记录命令账本收口与计划完成动作 | 成功 |
| 28 | `update_plan` | 将验证与逐项报告步骤标记完成 | 成功 |

## Claude 验收阶段（追加）

| # | 命令/动作 | 目的 | 结果 |
| --- | --- | --- | --- |
| 29 | `git status --short` + `git diff --stat` + 红线三 grep | 独立红线核查 | 成功，全部零违例 |
| 30 | `npm run check` | 快环全绿确认 | 成功 exit 0 |
| 31 | `npm run gate`（第 1 次） | 门禁 | 失败 exit 1：composer-browse-modal 存量 flake |
| 32 | `npx vitest run composer-browse-modal.test.tsx` | 单跑定性 | 成功 2/2，确认并发时序 flake |
| 33 | `npm run gate`（第 2 次） | 复跑 | 成功 exit 0 |
| 34 | `docker compose up -d --build frontend` | 部署 codex 版 | 成功 exit 0 |
| 35 | verify-title-switch.cjs（第 1 次） | 浏览器走查 | 首跑缺截图目录 ENOENT；建目录复跑全绿 CONSOLE_ERRORS=0 |
| 36 | 截图目测 t1–t4 | 像素级验收 | 发现空间页实例标签 Document≠Articles 镜像不对称（设计缺口） |
| 37 | 改 messages/en+zh 增 `paradigms.instanceLabel.*` + space-page 换键 + 03 附记 | 验收修正 | 成功 |
| 38 | `npm run gate`（第 3 次） | 修正后门禁 | 失败 exit 1：同一 flake 再红（3 跑 2 红） |
| 39 | 读测试源定位竞态 + waitFor 根治 | flake 根本解 | 成功 |
| 40 | `npm run gate`（第 4 次） | 终局门禁 | 成功 exit 0 |
| 41 | `docker compose up -d --build frontend` | 部署修正版 | 成功 exit 0 |
| 42 | verify-title-switch.cjs（第 2 次）+ t4 复目测 | 终局走查 | 全绿，空间页 Articles 119｜Paradigms 86 对称 |
