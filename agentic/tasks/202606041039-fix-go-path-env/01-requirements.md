# 01 需求分析

- Task ID: 202606041039-fix-go-path-env
- 需求标题: 修复 Codex 非交互 shell 找不到 Go 工具链
- 日期: 2026-06-04
- 负责人: Codex

用户交互终端执行 `which go` 返回 `/usr/local/go/bin/go`，但 Codex `exec_command` 的非交互 shell 找不到 `go`。目标是定位 PATH 差异根因，并做持久修复，让交互终端、登录 shell、GUI 启动的 Trae/Codex、当前 Codex 命令环境都能稳定找到 `go` / `gofmt`。非目标：不升级 Go，不改仓库构建脚本，不改系统级 root 配置。

验收标准：`command -v go` 和 `command -v gofmt` 在 Codex `exec_command` 中成功；`bash -lc` / `bash -lic` / `bash --login -c` 至少登录与交互模式能拿到 Go；当前会话无需重启即可通过 PATH 找到 Go。
