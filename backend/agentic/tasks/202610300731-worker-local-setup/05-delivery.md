# 交付

## 需求
在持久 worker VM 配好 code-scalpel 本地开发依赖；构建目录不绑定某位开发者的主目录。

## 现状
原路径入口强制单一个人绝对目录，Compose 重复 fallback；新 VM 缺 Docker、rsync、lint 及基础服务。

## 设计
统一路径入口 + XDG/HOME 默认 + shell override；保留源码只读、运行状态外置与路径安全边界。

## 实现
路径入口、Compose、后端二进制、前端镜像及文档一致使用可配置 BUILD。VM 安装官方工具及本地依赖，运行配置、凭据和数据不入库。

## 验证
- 默认/custom/空格/HOME 下 checkout/重叠/symlink 回归通过；全部 15 组 Compose 路径矩阵、前端镜像测试通过。
- 后端 CLI/API/worker 编译通过；Go 全量单测首次 89 个包通过、Rust mock 包失败，补标准 Go 入口后该包复验通过。未显式启用的依赖集成/e2e 不算通过。
- 前端 lint/typecheck、223 文件1536测试、API 契约检查通过；生产构建限制字体下载并发后通过。
- API 健康、首页 HTML、注册/登录/项目增读删通过；数据库迁移完成，Postgres/Redis/Neo4j healthy。
- 用户追加要求修复4条 lint 后，完整 `make gate` 通过：后端 lint 0 issues、测试通过、覆盖率47.3%（门槛45%），前端223文件1536测试及生产构建通过。

## 运行与交付边界
worker 仓库 `/workspace/projects/code-scalpel`。统一入口 VM `http://localhost:8000`，API 8080，frontend 3000。BUILD 通过 `source scripts/deployment-paths.sh` 获取；当前默认为用户状态目录。

状态/日志：`sudo systemctl status code-scalpel-api code-scalpel-web code-scalpel-minio code-scalpel-worker`；`sudo journalctl -u code-scalpel-api -f`。
前端 wrapper 持有镜像锁：再次开发、构建或跑前端质量门前先 `sudo systemctl stop code-scalpel-web`，结束后重启；开发模式在仓库执行 `make frontend-dev`。
后端工具质量门使用 `GOTOOLCHAIN=go1.25.11 make gate`；VM 字体下载并发配置在 BUILD/config/node-network.cjs，构建可设置 NODE_OPTIONS 加载。

现有 BUILD 数据不自动迁移；旧环境升级前可 `export CS_BUILD_ROOT=<原绝对目录>` 保持原状态位置。更换根目录需自行安排停机和数据迁移，改变量不会搬走数据。

完整质量门通过后按仓库流程提交并推送，保留 pre-push 门禁。LLM 凭据、Joern/全部语言分析器、协同编辑及完整生产栈不属于本次验收。

最终完整链路通过：同源入口登录 → 创建 Go 项目 → ZIP 上传 MinIO → Go worker/独立 runner 分析 → Neo4j 图谱写入 → API 返回4个语义实体 → 布局预计算及2个 tile → 删除临时项目。MinIO/API/web/worker 均 active，设为 VM 开机自动启动。默认 make build 现在包含第四个 analyze-runner 二进制。
