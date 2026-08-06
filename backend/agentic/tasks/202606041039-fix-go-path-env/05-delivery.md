# 05 交付总结与闭环

本次已闭环。根因是 Go 环境只写在 `~/.bashrc` 的交互区段内，而 `.bashrc` 顶部对非交互 shell 有 early return；用户终端是交互 bash，所以能找到 `/usr/local/go/bin/go`，Codex `exec_command` 和 GUI 启动的父进程继承环境不是交互 bash，所以拿不到 Go PATH。

已做三层修复：第一，新增 `~/.config/shell/env`，用幂等方式设置 `GOROOT=/usr/local/go`、`GOPATH=$HOME/go`，并把 `$GOROOT/bin` / `$GOPATH/bin` 放进 PATH；第二，`.bashrc` 在 interactive guard 前 source 该文件，`.profile` 登录时也 source 该文件，避免交互/登录模式漂移；第三，新增 `~/.config/environment.d/10-go.conf` 并执行 `systemctl --user import-environment PATH GOROOT GOPATH`，让未来 GUI/systemd user 启动的进程继承 Go PATH。同时，为当前已经启动的 Codex 会话创建 `~/.local/bin/go` 和 `~/.local/bin/gofmt` symlink，因为 `~/.local/bin` 已在现有 PATH 中，无需重启即可生效。

验证结果：当前 Codex `command -v go` / `gofmt` 成功，`bash -lc`、`bash --login -c`、`bash -lic` 均能找到 Go，`go env GOROOT GOPATH` 返回 `/usr/local/go` 与 `/home/quboliu/go`，`systemctl --user show-environment` 已包含 Go PATH。遗留说明：已经运行中的 GUI 应用不会自动重读自身进程环境；但本次已通过 symlink 修复当前 Codex，会话后续新开的 GUI/systemd user 子进程会从导入后的环境继承。
