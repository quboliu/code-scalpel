# Code Scalpel CLI

`code-scalpel` 现在同时支持两类用法：

- 平台 CLI：像 `gh` 一样操作服务端能力，覆盖 Web 端核心流程
- 兼容模式：保留原有本地离线分析能力

## 1. 构建

```bash
make build-cli
./bin/code-scalpel version
```

## 2. CLI 配置

默认 API Base URL:

```text
http://localhost:8080/api/v1
```

查看配置：

```bash
code-scalpel config show
code-scalpel config path
```

设置 API 地址：

```bash
code-scalpel config set-base-url --value http://localhost:8080/api/v1
```

配置文件默认保存在：

```text
$XDG_CONFIG_HOME/code-scalpel/config.json
```

如果系统没有设置 `XDG_CONFIG_HOME`，会落到当前用户的标准配置目录。

## 3. 认证

注册并登录：

```bash
code-scalpel auth register \
  --email you@example.com \
  --password 'your-password' \
  --display-name 'Your Name'
```

登录：

```bash
code-scalpel auth login \
  --email admin@codescalpel.local \
  --password 'Admin123456!'
```

查看当前身份：

```bash
code-scalpel auth me
```

退出登录：

```bash
code-scalpel auth logout
```

## 4. 项目管理

列出项目：

```bash
code-scalpel projects list
code-scalpel projects list --include-public
```

创建项目：

```bash
code-scalpel projects create \
  --name demo-go \
  --description 'demo project' \
  --visibility private \
  --source-type zip_upload \
  --language go
```

若用 git 源（`--source-type git_url`），需用 `--source-url` 指定仓库地址（`cmd/cli/platform.go:444-445`）：

```bash
code-scalpel projects create \
  --name demo-git \
  --source-type git_url \
  --source-url https://github.com/example/repo.git \
  --language go
```

查看项目：

```bash
code-scalpel projects get <project-id>
```

更新项目：

```bash
code-scalpel projects update <project-id> \
  --name demo-go-v2 \
  --description 'updated'
```

删除项目：

```bash
code-scalpel projects delete <project-id> --yes
```

## 5. 上传源码并触发分析

上传 ZIP：

```bash
code-scalpel projects upload <project-id> --file ./source.zip
```

触发分析：

```bash
code-scalpel projects analyze <project-id> --language go
```

强制重新分析（即使源码未变化）：

```bash
code-scalpel projects analyze <project-id> --language go --force
```

等待分析完成：

```bash
code-scalpel projects analyze <project-id> --language go --wait
# 可选 --poll-interval 调整轮询间隔（默认 5s，platform.go:593）
```

当项目源码与上次成功分析一致时，CLI 默认会提示源码未变化；如果你确实需要重新跑一次分析，可以显式追加 `--force`。

查看项目下的 jobs：

```bash
code-scalpel projects jobs <project-id>
```

查看单个 job：

```bash
code-scalpel jobs get <job-id>
```

## 6. 图谱与文件浏览

导出图谱：

```bash
code-scalpel projects graph <project-id> --json
code-scalpel projects graph <project-id> --output ./graph.json
code-scalpel projects graph <project-id> --max-nodes 1000   # 默认 500（platform.go:660）
```

查看文件树：

```bash
code-scalpel projects files tree <project-id>
code-scalpel projects files tree <project-id> --json
```

查看文件内容：

```bash
code-scalpel projects files content <project-id> --path main.go
code-scalpel projects files content <project-id> --path internal/app.go --output ./app.go
```

对于二进制或 base64 返回内容，`--output` 默认会自动解码并写入本地文件。

## 7. JSON 输出

大多数平台命令支持 `--json`，便于脚本集成：

```bash
code-scalpel projects list --json
code-scalpel jobs get <job-id> --json
```

## 8. 兼容旧版离线分析

原有 CLI 参数保持不变：

```bash
code-scalpel -lang=go -dir=./example/sample_project -format=text
code-scalpel -lang=java -dir=./example/testdata/java -format=ir-json
```

也就是说，新增平台 CLI 后，不影响当前基于 `-lang/-dir/-format` 的本地分析流程。
