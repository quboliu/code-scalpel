# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git branch --show-current` | 确认当前工作分支 | 成功，当前分支为 `main` |
| 2 | `git rev-parse main` | 查询 `main` 完整提交哈希 | 成功，得到 `0000acfdd033213f216e730dac079096b2edd7aa` |
| 3 | `git describe --tags --abbrev=0 main` | 查询 `main` 最近 tag | 成功，最近 tag 为 `v1.3.1` |
| 4 | `git log -1 --format=%H%n%h%n%ci%n%s main` | 查询 `main` 最新提交元信息 | 成功，短哈希 `0000acfd`，提交时间 `2026-06-07 07:21:49 -0400` |
| 5 | `git describe --tags --long main` | 查询 `main` 相对最近 tag 的开发态版本描述 | 成功，得到 `v1.3.1-330-g0000acfd` |
| 6 | `git tag --points-at main` | 确认 `main` 当前提交是否直接打 tag | 成功，无输出，表示当前提交没有 tag |
| 7 | `rg --files -g 'package.json' -g 'package-lock.json' -g 'go.mod' -g 'Cargo.toml' -g 'pyproject.toml' -g 'VERSION' -g 'version.txt' -g '*.csproj'` | 搜索仓库内常见版本声明文件 | 成功，发现 `go.mod`、多个 `package.json`、`Cargo.toml` 等文件 |
| 8 | `rg '"version"\\s*:' ...` | 查询主要 `package.json` 的版本字段 | 成功，主要前端与部署包多为 `0.1.0`，`scripts/perf` 为 `1.0.0` |
| 9 | `rg 'version|Version|VERSION' go.mod internal web cmd -g '*.go' -g '*.ts' -g '*.tsx' -g '*.json'` | 查询源码内版本声明 | 成功，发现 `internal/version/version.go` 声明 `Version = "0.1.0"`，CLI 默认 `version = "dev"` |
| 10 | `sed -n '1,80p' internal/version/version.go` | 读取后端版本声明文件 | 成功，确认 `Version = "0.1.0"` |
| 11 | `sed -n '1,60p' web/app/package.json` | 读取前端包版本声明 | 成功，确认 `version` 为 `0.1.0` |
| 12 | `sed -n '1,80p' cmd/cli/main.go` | 读取 CLI 默认版本变量 | 成功，确认默认 `version = "dev"` |
| 13 | `git status -sb` | 查看本地与远端跟踪状态及未跟踪文件 | 成功，`main...origin/main` 无 ahead/behind；存在既有未跟踪目录 `agentic/tasks/202606071448-git-log-0605-0607/` |
| 14 | `git fetch origin main --tags` | 更新远端 `main` 与 tags，避免本地引用过期 | 成功，远端 `main` fetch 完成 |
| 15 | `mkdir -p agentic/tasks/202606072147-main-version-check` | 创建本次查询任务目录 | 成功 |
| 16 | `apply_patch` | 新增本次查询交付记录与命令记录 | 成功 |
| 17 | `git status --short` | 确认最终工作区状态 | 成功，显示本次新增目录 `agentic/tasks/202606072147-main-version-check/`，另有既有未跟踪目录 `agentic/tasks/202606071448-git-log-0605-0607/` |
