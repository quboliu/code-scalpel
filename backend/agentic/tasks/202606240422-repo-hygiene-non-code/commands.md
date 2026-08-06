# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 检查开工前工作区状态 | 成功，工作区干净，`main` ahead `origin/main` |
| 2 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 成功，输出 `202606240422` |
| 3 | `git ls-files '.env' ...` | 检查被跟踪的本地配置/生成物 | 成功，确认 `.env` 被跟踪 |
| 4 | `find agentic/tasks ... | wc -l` | 统计任务档案顶层目录数量 | 成功，顶层 812 个，`_archive` 为空 |
| 5 | `awk -F= ... .env` | 只读取 `.env` 键名，避免输出真实值 | 成功，确认 S3 相关键 |
| 6 | `find . -name '*env*example*' ...` | 查找已有 env example | 成功，未发现 |
| 7 | `find docs ... | rg 'repo|layout|directory|目录|onboarding|architecture'` | 查找目录地图相关文档 | 成功，未发现独立 repo map |
| 8 | `sed -n '1,260p' .gitignore` | 阅读 ignore 规则 | 成功 |
| 9 | `find agentic/tasks ... | awk ...` | 按月份/日期统计任务目录 | 成功，确认 202603-202606 分布 |
| 10 | `rg -n 'agentic/tasks/[0-9]{12}-|tasks/[0-9]{12}-' --glob '!agentic/tasks/**' .` | 检查任务目录外部引用数量 | 成功，存在外部引用，需保守归档 |
| 11 | `mkdir -p agentic/tasks/202606240422-repo-hygiene-non-code` | 创建任务目录 | 成功 |
| 12 | `apply_patch` | 新增 01/02/03 和 commands 文档 | 成功 |
| 13 | `git rm --cached .env` | 从 Git index 移除本地敏感配置，保留工作区文件 | 成功，`.env` 已 staged 为删除 |
| 14 | `apply_patch` | 新增 `.env.example` 并收紧 `.gitignore` 本地配置、缓存、运行数据规则 | 成功 |
| 15 | `git status --short --branch` | 复核第一批改动范围 | 成功，显示 `.env` 删除、`.gitignore` 修改、`.env.example` 和任务文档新增 |
| 16 | `git ls-files .env .env.example` | 验证 `.env` 已不再作为跟踪文件 | 成功，无输出 |
| 17 | `test -f .env ... && git check-ignore ...` | 验证本地 `.env` 保留且被 ignore，`.env.example` 可提交 | 成功，`.env local exists`、`.env ignored`、`.env.example not ignored` |
| 18 | `git add ... && git commit ...` | 提交第一批本地配置治理 | 成功，提交 `b78025a7` |
| 19 | `find docs -maxdepth 2 -type f ...` | 盘点现有文档入口 | 成功，确认 onboarding 只有前端/后端导读 |
| 20 | `sed -n '1,220p' docs/onboarding/README.md` | 阅读 onboarding 入口文档 | 成功 |
| 21 | `find . -maxdepth 2 -type d ...` | 盘点顶层和二级目录 | 成功，识别产品代码、运行资产、dev-time agent、本地参考和生成物目录 |
| 22 | `apply_patch` | 新增 `docs/onboarding/repo-map.md` 并更新 onboarding README 入口 | 成功 |
| 23 | `git add ... && git commit ...` | 提交第二批目录地图文档 | 成功，提交 `c8118f52` |
| 24 | `cutoff=202606010000 ... git grep ...` | 干跑统计可归档旧任务 | 成功，447 个候选，59 个外部引用，388 个可归档 |
| 25 | `cutoff=202606010000 ... git mv ...` | 将无外部引用旧任务归档到 `_archive/YYYY-MM/` | 成功，移动 388 个目录，跳过 59 个外部引用目录和 1 个非 dated 目录 |
| 26 | `find agentic/tasks ... | wc -l` | 统计归档后目录数量 | 成功，顶层 426 个，归档月份 3 个，归档任务 388 个 |
| 27 | `git grep` 校验归档目录 task-id | 确认已归档 task-id 未在任务目录外被引用 | 成功，`external_reference_hits=0` |
| 28 | `git add ... && git commit ...` | 提交第三批任务归档 | 成功，提交 `d0e52c53` |
| 29 | `git status --short --branch` | 最终工作区状态验证 | 成功，`main` ahead `origin/main` 11 个提交，无未提交文件 |
| 30 | `git ls-files .env/.env.example` 与 `git check-ignore` | 最终验证 env 跟踪和 ignore 状态 | 成功，`.env` 未跟踪、本地保留且被 ignore，`.env.example` 被跟踪且不被 ignore |
| 31 | `find agentic/tasks ... | wc -l` | 最终验证任务归档数量 | 成功，顶层 426 个，归档任务 388 个，归档月份 3 个 |
| 32 | `git grep` 校验归档目录 task-id | 最终验证归档目录没有外部引用 | 成功，`external_reference_hits=0` |
| 33 | `git log --oneline -5` | 确认分批提交历史 | 成功，看到 `b78025a7`、`c8118f52`、`d0e52c53` |
| 34 | `apply_patch` | 新增 04 验证记录、05 交付总结并补 commands | 成功 |
