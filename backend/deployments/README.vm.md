# 专用 VM 部署

此部署在持久 Debian ARM64 VM `code-scalpel` 内运行，保留 Web 前后端、各语言 Worker、生成 Worker、协同、存储、渲染与监控组件。桌面版仍搁置。源码位于 `/workspace/projects/code-scalpel`；运行状态、秘密、日志和缓存均位于 `/home/admin/BUILD/projs/code-scalpel`，不放入源码目录。

## 日常启动

Mac 上启动原有 Tart VM，保留 workspace 挂载；不要重新 clone 或销毁 VM。guest 开机会自动运行已启用的 `code-scalpel-stack.service`。启动脚本重新读取当前 IPv4 地址，更新 Web、对象存储和协同端点，保留已有密码和 API key。地址可能随 DHCP 变化。

在 guest 内检查：

```bash
sudo systemctl status code-scalpel-stack.service
cd /workspace/projects/code-scalpel
./scripts/vm-deploy.sh ps -a
```

实际访问地址、管理员邮箱与网页登录密码保存在受限文件 `/workspace/management/code-scalpel/access.txt`。该文件不含模型 API key。API key 仅保存在 BUILD 的 `secrets/deepseek.key` 和生成的 `secrets/vm.env`；不得输出到对话、提交或传给浏览器。

## 重新构建和部署

所有操作在 VM 的 admin 用户下执行，并保留同一 BUILD 根：

```bash
export CS_BUILD_ROOT=/home/admin/BUILD
cd /workspace/projects/code-scalpel
./scripts/vm-deploy.sh build
./scripts/vm-deploy.sh up -d --no-build --wait --wait-timeout 300
```

`vm-deploy.sh` 始终经过仓库的 Compose 路径硬门，不要改用裸 Compose 命令。存储数据使用 BUILD bind，不使用 named volume。MinIO 从固定官方 release 构建；三个官方 OFL 字体随前端打包；Go 分析缓存单独持久化。

systemd 单元模板位于 `systemd/code-scalpel-stack.service`。若修复或重新安装该单元，在 guest 内将它安装到 `/etc/systemd/system/` 后运行 `systemctl daemon-reload` 和 `systemctl enable code-scalpel-stack.service`，不要覆盖现有秘密。

## Gin 样例与模型

样例目录 `/workspace/samples/gin` 固定到 v1.12.0，commit `73726dc606796a025971fe451f0aa6f1b9b847f6`。首次分析前，bootstrap 在临时容器中准备依赖；分析 runner 继续保持离线。重跑命令：

```bash
python3 scripts/bootstrap-gin-sample.py --force
```

不带 `--force` 时验证现有样例、`gin.Engine` 和 `Engine.ServeHTTP` 的真实语义结果。验收凭据和 JSON 记录写入 BUILD，不输出认证 token。

语言模型使用 DeepSeek `deepseek-flash`；向量服务使用本地 Ollama `bge-m3`，1024 维。模型数据位于 BUILD `runtime/main/ollama`。已有 VM 不需要重新下载；新环境必须先准备该模型，再进行向量验收。

## 停机与恢复

任务完成后默认保持 VM 运行。仅在用户要求停机或维护时，正常关闭 guest 并确认 Tart 状态 stopped。保留原有磁盘、workspace、BUILD、秘密与认证，不自动生成 checkpoint。宿主机并未配置该 VM 的开机自启。

## 验证记录

部署验证位于 BUILD `verification/`，日志位于 `logs/`。核心证据包括 `gin-sample.json`、`browser/browser-smoke.json`、`network-chain.json`、`collab-smoke.json`、模型与 embedding 回执以及 `secret-leak-scan.json`。日志可能含运行秘密，只能经管理目录内的脱敏工具查看；不要直接粘贴原始日志或完整环境配置。

开发检查须使用本项目 `go.mod` 的 Go 1.25.11 工具链。VM 母机的默认 Go 版本较新，直接使用会使固定版本 linter 无法读取其导出格式；为本项目设置 `GOTOOLCHAIN=go1.25.11`，不改变其他项目的默认工具链。
