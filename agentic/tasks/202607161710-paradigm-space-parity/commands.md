# commands.md — 202607161710-paradigm-space-parity（frontend）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `cat agentic/tasks/202607161710-paradigm-space-parity/03-design.md` | 动手前完整通读唯一事实来源 | 成功 |
| 2 | `git status --short` + `rg`/`cat` 读取 codesets 骨架、toolbar、筛选 hook、范式 model/page 与测试约定 | 建立工作区基线并核对同构来源 | 基线仅有未跟踪的本任务文档目录；无既有代码改动 |
| 3 | `npx vitest run src/__tests__/paradigms/paradigm-space-filters.test.ts`（最终代码复跑） | 定向验证新 hook 的六类谓词、全量计数、OR/AND、搜索、排序、清空和 engine 门槛 | exit 0；1 文件、11 测试通过 |
| 4 | `npx tsc --noEmit` | 独立 TypeScript 完成判据 | exit 0；零错误 |
| 5 | `npm run lint` | 静态检查 | 首轮捕获 doc toggle 内直接调用 hook 的规则错误；改为现有 `useI18n` 解构 `t` 后复跑 exit 0，仅仓库既有 warning |
| 6 | `npm run check`（最终代码复跑） | 完整 lint + typecheck + Vitest 门禁 | exit 0；141 个测试文件、721 个测试全部通过 |
| 7 | `grep -rn "shelf.selectionMode\|space.subtitle\|space.statLinks" src messages` | 验证三个删除键零引用 | 无输出，预期 exit 1 |
| 8 | `grep -rn "My Assets" src/modules/paradigms` | 验证范式模块面包屑字样零残留 | 无输出，预期 exit 1 |
| 9 | `grep -n "max-w-6xl\|radial-gradient\|ParadigmOriginFilter\|paradigms.shelf.myAssets\|border-t" src/modules/paradigms/pages/space-page.tsx` | 验证旧容器、hero、面包屑、origin 分段控件和分隔线零残留 | 无输出，预期 exit 1 |
| 10 | `rg -n -F` 对照 codesets 与 space 的 grid、rail、toolbar、搜索框、移动端 rail 类串；`rg` 检查 queryKey/请求参数 | 像素骨架与一次全量查询自查 | 两页共同命中同一类串；space 命中 `['paradigms', 'shelf', kind, 'all']` 与 `target_kind: kind`，无 `origin` 参数 |
| 11 | `node -e '…paradigm i18n parity assertions…'` | 校验 en/zh 新 filters/actions 的键和值完全符合 D 节，并确认删除键不存在 | exit 0；`paradigm i18n parity: ok` |
| 12 | `git diff --exit-code -- openapi src/components/paradigms/ParadigmViewTitle.tsx src/components/paradigms/ParadigmSpaceCard.tsx src/components/paradigms/ParadigmOriginFilter.tsx src/components/hf/FilterRail.tsx` | 红线文件零 diff 审计 | exit 0；无 diff |
| 13 | `git diff --unified=0 -- <三实例页> <货架页>` | toggle 限域审计 | codesets/货架各仅 toggle 一行；doc/diagram 各仅 toggle 与其必需的 `t` 解构 |
| 14 | `git diff --check` + `git diff --stat` + `git status --short` | 最终 whitespace、触碰面和未提交状态审计 | exit 0；触碰面与 03-design.md 一致，未 commit/push |

未执行 `git commit`、`git push` 或任何 Docker 命令。

## Claude 验收阶段（追加）

| # | 命令/动作 | 目的 | 结果 |
| --- | --- | --- | --- |
| A1 | `git diff --stat` + 删除键/面包屑/保护组件三组 grep | 独立红线核查 | 成功，全零违例；manifest.ts 注释行定性放行 |
| A2 | 通读 use-paradigm-space-filters.ts | hook 谓词逻辑审计 | 成功，OR/AND/计数/条件引擎节/排序全对 |
| A3 | `npm run gate` | 门禁（显式 exit code） | 成功 exit 0 |
| A4 | `docker compose up -d --build frontend` | 部署 | 成功 exit 0 |
| A5 | verify-space-parity.cjs ×4 轮 | 几何+交互+双语走查 | 前三轮红均为脚本缺陷（textContent 误报 flight script/点击撞卡片徽章/clearN 正则），第四轮全绿 CONSOLE_ERRORS=0 |
| A6 | 截图 p1–p5 目测 | 像素级验收 | 通过：两页 rail x=126/w=294、标题 y=93 逐像素相同 |
