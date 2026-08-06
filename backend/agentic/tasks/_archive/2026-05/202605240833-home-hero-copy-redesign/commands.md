# 命令与工具记录

- Task ID: 202605240833-home-hero-copy-redesign
- 日期: 2026-05-24

| # | 命令 / 工具 | 用途 | 结果 |
|---|---|---|---|
| 1 | Agent (Explore) 摸主页 | 找 hero 文件 + 当前文案 | ✅ page.tsx + i18n.tsx |
| 2 | `date +%Y%m%d%H%M` | task-id | 202605240833 |
| 3 | Read i18n.tsx:240-300 + 1080-1140 | 看中英 home.* keys 现状 | ✅ |
| 4 | Read page.tsx:80-210 | 看 hero 排版骨架 | ✅ |
| 5 | `mkdir tasks/202605240833-home-hero-copy-redesign` | 建目录 | ✅ |
| 6 | Write 01/02/_design-brief | 三件套 | ✅ |
| 7 | `codex exec -m gpt-5.5` 后台 | 出 5 套候选 | ✅ |
| 8 | `agy -p --print-timeout 540` 后台 | 评审 + 出 5 套 | ✅ |
| 9 | Write _claude-candidates.md（独立 5 套） | 自家方案 | ✅ |
| 10 | Read 两份产出 | 合并 | ✅ |
| 11 | Write 03-design.md（4 个最强候选） | 决断列表 | ✅ |
| 12 | AskUserQuestion（4 个 preview 候选 + modules 是否一起改） | 用户挑 | ✅ 选 B + 一起改 |
| 13 | Edit i18n.tsx 改 zh×5 + en×5 = 10 处 | 落地文案 | ✅ |
| 14 | `cd web/app && npx tsc --noEmit` | 类型 | ✅ |
| 15 | `npx vitest run` | 单测 | ✅ 14/100 |
| 16 | `cd deployments && docker compose up -d --build frontend` | 部署 | ✅ Started |
| 17 | `curl / \| grep ...` | 症状级验证 | ✅ 新英文文案 SSR 生效 |
| 18 | Write 04/05 + commands | 收口 | ✅ |
| 19 | `git add ... && git commit && git push` | 推送 | _待_ |

## 协作

| 方 | 角色 | 改代码 |
|---|---|---|
| claude | 全程 + 实施 | ✅ |
| codex gpt-5.5 | 独立出 5 套候选 + 推荐 1 套（仅文案，不改代码） | ❌ |
| agy | 评审 + 独立出 5 套候选 + 推荐 1 套（仅文案，不改代码） | ❌ |
