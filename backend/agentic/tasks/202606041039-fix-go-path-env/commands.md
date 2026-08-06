# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `printf '%s\n' "$PATH"` | 查看 Codex 当前 PATH | 成功，缺 `/usr/local/go/bin` 与 `$HOME/go/bin` |
| 2 | `bash -lc 'printf "%s\n" "$PATH"; command -v go || true'` | 复现非交互 shell 找不到 go | 成功复现，未找到 go |
| 3 | `bash -lic 'printf "%s\n" "$PATH"; command -v go || true'` | 对比交互 shell | 成功，找到 `/usr/local/go/bin/go` |
| 4 | `bash --login -c 'printf "%s\n" "$PATH"; command -v go || true'` | 对比登录非交互 shell | 成功，未找到 go |
| 5 | `rg -n "go/bin|GOROOT|GOPATH|/usr/local/go" ...` | 查找 Go PATH 配置位置 | 成功，发现只在 `.bashrc` early return 后 |
| 6 | `sed -n '1,180p' ~/.bashrc` | 读取 `.bashrc` 关键内容 | 成功 |
| 7 | `sed -n '1,220p' ~/.profile` | 读取 `.profile` 关键内容 | 成功 |
| 8 | `env | rg '^(PATH|BASH_ENV|SHELL|HOME|USER)='` | 查看 Codex 父进程继承环境 | 成功，父环境缺 Go PATH |
| 9 | `mkdir -p ...` | 创建任务文档与本地 env 目录 | 成功 |
| 10 | `apply_patch` | 新增共享 shell env、systemd environment.d，并调整 `.bashrc` / `.profile` | 成功 |
| 11 | `ln -sf /usr/local/go/bin/go ~/.local/bin/go` | 当前会话即时修复 go 查找 | 成功 |
| 12 | `ln -sf /usr/local/go/bin/gofmt ~/.local/bin/gofmt` | 当前会话即时修复 gofmt 查找 | 成功 |
| 13 | `systemctl --user import-environment PATH GOROOT GOPATH` | 导入 Go PATH 到 systemd user manager | 成功 |
| 14 | `command -v go; command -v gofmt; go env GOROOT GOPATH` | 验证当前 Codex exec 环境 | 成功 |
| 15 | `bash -lc 'command -v go; command -v gofmt; go env GOROOT GOPATH'` | 验证非交互 bash | 成功 |
| 16 | `bash --login -c 'command -v go; command -v gofmt; go env GOROOT GOPATH'` | 验证登录 bash | 成功 |
| 17 | `bash -lic 'command -v go; command -v gofmt; go env GOROOT GOPATH'` | 验证交互 bash | 成功 |
| 18 | `systemctl --user show-environment | rg '^(PATH|GOROOT|GOPATH)='` | 验证 systemd user 环境 | 成功 |
