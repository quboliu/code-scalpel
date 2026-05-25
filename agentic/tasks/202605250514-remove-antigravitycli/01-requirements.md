# 需求分析（S 级摘要）

## 任务信息

- Task ID: 202605250514-remove-antigravitycli
- 日期: 2026-05-25
- 任务级别: S（单目录删除，git-tracked 1 文件）

## 背景与目标

`.antigravitycli/` 是 Gemini CLI 时代留下的项目级配置 dotdir，仅含一个软链
指向 `~/.gemini/config/projects/<uuid>.json`：

- Gemini CLI 2026-06-18 停服（Google 已宣布替代为 Antigravity CLI）
- 新版 Antigravity CLI/IDE **不读** `.antigravitycli/`，改读 `.agents/skills/`
- 软链指向的家目录文件随 Gemini CLI 停服可能消失
- 留在仓库里只会让新协作者误以为是活配置

直接清理。

## 输出

- `git rm -r .antigravitycli/`
- agentic/conventions/ 或其他文档若引用此目录则同步清理（核查后无引用）

## 验收

- VC1: `ls .antigravitycli` 返回 No such file or directory
- VC2: 路由漂移仍 0 mismatch
- VC3: `grep -rE '\.antigravitycli' --include='*.md' .` 无活文档引用（task 历史叙述可保留）
