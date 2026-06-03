# 01 需求分析

task: 202606030020-frontend-verify-skill
级别: A（新建 dev-time skill：脚本 + SKILL.md + sync 投射）

## 背景
本会话多次用「现写 puppeteer 脚本 + Bash 跑 + Read 看图」对真实部署前端做症状级验证（截图、量 DOM、收集 console error）。用户要求把这套能力**固化为一个真正的项目级 skill**，避免每次重写脚本。

## 关键约束（CLAUDE.md）
- 这是**给开发期 agent 用的 dev-time skill**，绝不能写进产品 `skills/`（那是 seed 到 DB、给最终用户的）。
- 本 repo 既有约定：dev-time skill 的 canonical 源在 `.agents/skills/<name>/`，由 `sync-agentic/sync.py` 投射（symlink）到 `.claude/skills/`、`.opencode/skills/` 等各工具私有路径。
- 凭证纪律：token/密码只走 shell env，绝不 echo / 落盘明文。
- 验证纪律：只打真实 deployed endpoint，不模拟。

## 目标
- 新建 skill `frontend-verify`：封装「登录态注入 + 截图 + 量 DOM 几何 + 收集 console error 门禁」标准流程。
- 既能 CLI 一行截图，也能库模式写复杂交互验证。
- 投射到各 dev 工具路径，可被 `/frontend-verify` 或自然语言触发。

## 验收
- `.agents/skills/frontend-verify/` 有 SKILL.md（含 frontmatter + 触发词）+ verify.cjs。
- sync 后 `.claude/skills/frontend-verify` symlink 生效。
- CLI 与库模式都实跑通过（dogfood：截图、measure、clickText、0 error、退码 0）。
