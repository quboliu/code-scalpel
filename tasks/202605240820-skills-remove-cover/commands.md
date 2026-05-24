# 命令与工具记录

- Task ID: 202605240820-skills-remove-cover
- 日期: 2026-05-24

| # | 命令 / 工具 | 用途 | 结果 |
|---|---|---|---|
| 1 | `ls -lt ~/WorkSpace/DataVolume/pics/` | 找用户最新截图 | PixPin 2026-05-24 20-17-18 |
| 2 | Read 截图 | 看红框范围 | ✅ 确认红框 = cover hero 区，且 cover 显示成 Building2/GitBranch 等字符串 |
| 3 | `grep -rn 'cover\|封面' web/app/src/components/skills/` | 找编辑器内封面入口 | ✅ skill-editor.tsx:578-625 |
| 4 | `grep -rln 'skill-covers' web/app/src --include='*.ts*'` | 找 skill-covers.ts 被谁引用 | ✅ 仅 page.tsx 间接(其实不用) 和 skill-editor.tsx |
| 5 | `date +%Y%m%d%H%M` | task-id 时间 | 202605240820 |
| 6 | `mkdir -p tasks/202605240820-skills-remove-cover` + `cp 截图 _user-screenshot.png` | 建 task 目录存证据 | ✅ |
| 7 | Write 01/02/03 | 三件套 | ✅ |
| 8 | Edit page.tsx 删 cover/anchor 相关 import 与渲染块 | 主体改动 | ✅ |
| 9 | Write _components/skill-visual.ts（瘦身） | 删 pickSkillAnchor 等 | ✅ |
| 10 | Edit skill-editor.tsx 删封面 Labeled + import + 局部变量 | 编辑器改动 | ✅ |
| 11 | `rm web/app/src/lib/skill-covers.ts` | 整文件删 | ✅ |
| 12 | `grep -rln 'skill-covers\|getSkillCover\|SKILL_COVERS'` | 残留扫描 | ✅ 仅剩 page.tsx 一条注释，已清理 |
| 13 | `cd web/app && npx tsc --noEmit` | 类型检查 | ✅ 零本任务错误 |
| 14 | `npx vitest run` | 单测 | ✅ 14 文件 / 100 case |
| 15 | `cd deployments && docker compose up -d --build frontend` | 部署 | ✅ Started |
| 16 | `curl /skills` | 路由 | ✅ 200 |
| 17 | Write 04/05/commands | 收口 | ✅ |
| 18 | `git add ... && git commit && git push origin main` | 推送 | _待_ |

## 协作

| 方 | 角色 | 改代码 |
|---|---|---|
| claude | 全部 | ✅ |
| codex | 不参与（任务简单+用户已明确指令） | ❌ |
| agy | 不参与 | ❌ |
