# 命令与工具记录

## 文档信息

- Task ID: 202605192257-retire-studio-workbench
- 日期: 2026-05-19

## 命令记录

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `date` | 取 task-id 时间前缀 | ✅ 202605192257 |
| 2 | `grep -rn 'studio' web/app/src -l` | 列举所有 studio 相关文件 | ✅ 11 文件 |
| 3 | `ls studio/` | 摸 studio 路由结构 | ✅ page/_components/runs/artifacts |
| 4 | `grep -n 'studio\|tab\|href' layout.tsx` | 定位导航 tab | ✅ 第 45 行 |
| 5 | `grep -rn 'studio/artifacts\|studio/runs'` | 摸跨路由链接依赖 | ✅ agent 流程依赖 studio/artifacts |
| 6 | `grep -n 'export' _components.tsx` + 各页 import | 画 _components 依赖图 | ✅ 三方共用 |
| 7 | `grep -n 'Sparkles' / i18n keys` | 定位死导入与 i18n 键 | ✅ |
| 8 | `rm studio/page.tsx` | 删除工作台页 | ✅ |
| 9 | Edit `layout.tsx` | 删导航 tab + Sparkles 导入 | ✅ |
| 10 | Edit `codesets/[id]/page.tsx` | 删 QuickLink + Sparkles 导入 | ✅ |
| 11 | Edit `tasks/generation/page.tsx` | run 链接改指 run 详情 | ✅ |
| 12 | Edit `studio/runs/[runId]/page.tsx` ×2 | backHref → /agent | ✅ |
| 13 | Edit `studio/artifacts/[artifactId]/page.tsx` | backHref → /agent | ✅ |
| 14 | `grep -rhoE 'studio\.\w+' --exclude=i18n.tsx` | 交叉核对 studio.* 键真实引用 | ⚠️→✅ 首次 grep -h 抑制文件名致 i18n.tsx 自身定义未排除，结论错误；用 `--exclude` 重做后正确 |
| 15 | `comm -23/-12` 比对 | 区分死键(28)/仍用键(8) | ✅ |
| 16 | Edit `i18n.tsx` ×6 | 删 28 死键×2 locale + 删 3 入口键×2 locale + backToStudio→backToAgent×2 | ✅ |
| 17 | `grep -rn backToStudio / 已删键 / Sparkles / /studio` | 悬挂引用核查 | ✅ 全无残留 |
| 18 | `docker compose build frontend` | 前端构建验证 | ✅ 通过 |
| 19 | `docker compose up -d frontend` | 重启前端 | ✅ |

## 失败 / 学到的

1. **`grep -rhoE ... | grep -v i18n` 不能排除 i18n.tsx 自身**
   - `-h` 抑制了文件名，`grep -v i18n` 是按行内容过滤，提取出的 token（如 `studio.title`）
     里不含 "i18n"，所以 i18n.tsx 自己的键定义全部被算成「被引用」
   - 后果：首次交叉核对得出「36 个键全部仍被引用」的错误结论
   - 修复：改用 `grep --exclude='i18n.tsx'` 在文件层面排除
   - 教训：核对「键是否被引用」时，必须从扫描范围里物理排除键的定义文件本身

2. **现状假设被证据推翻**
   - 02-current-state 起初假设 `studio.*` 区段「仅 page.tsx 使用」
   - 正确核对发现 8 个键（diagramSet / referenceDocs 等 D3 UI 键）被 agent/paper
     运行页复用 —— 删除前的交叉核对避免了误删导致 paper 卡 UI 文案丢失
