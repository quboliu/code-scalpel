# 验证结果

## 部署与访问

原有持久 VM 已恢复，资源为 6 vCPU、16 GiB RAM、120 GB 磁盘和 4 GiB swap。当前入口为 http://172.20.96.122:8000。25 个常驻服务运行正常；有 healthcheck 的服务全部 healthy；3 个初始化任务均退出 0。`code-scalpel-stack.service` 为 active、enabled。用户确认 Mac 宿主机可以打开当前地址；Mac 手动登录尚未完成，不能记录为用户登录验收通过。自动 Chromium 登录已通过。

启动脚本按当前 DHCP 地址更新同源入口、对象存储公开地址和协同入口，原有秘密不旋转。正常恢复了原磁盘、数据库、源码、缓存与样例，没有重建 VM。MinIO init 的 completed dependency 修复后，Compose `--wait` 与 systemd 正常完成。

## Gin 源码和分析

固定 Gin v1.12.0、commit 73726dc606796a025971fe451f0aa6f1b9b847f6；上传 ZIP 248804 字节，源码树 130 文件、17 目录。源码 gin.go 全文读取与浏览器编辑器展示均通过。

首轮离线 loader 缺依赖而跳过 3 包的结果不作完整验收。预热持久模块缓存后，7 个根包均加载成功。原 2 GiB 地址空间限制在约 0.5–0.6 GiB 实际堆用量时触发 OOM；VM overlay 将地址空间限制设为 8 GiB，Go 软预算 2 GiB，容器硬上限仍为 4 GiB。随后观察到外部类型字段的标准库绝对路径引发指纹拒绝，改为依据 Go 根包 FILE 清单计算指纹，保留危险 FILE 路径拒绝。

回归用例先在旧实现失败，再在修复后通过。完整真实任务 `4f9a585f-de35-4d41-a9de-35d923ca0303` 已 success/analyzed。API 查到 `github.com/gin-gonic/gin.Engine`（Struct，gin.go:92）与 `github.com/gin-gonic/gin.(Engine).ServeHTTP`（Method，gin.go:662）。IR 含 16122 节点、8703 边；根包文件为 52 个。上述验证证明样例核心语义与主链可用，不声称证明所有图谱绝对正确。

## 浏览器、存储、协同与渲染

真实 Chromium 已通过登录、Gin 列表、gin.go 编辑器、图谱页及 ServeHTTP 搜索。没有 pageerror，没有失败的同源 HTTP 响应。截图和 JSON 位于 BUILD `verification/browser/`。

同源 `/health`、`/ready` 为 200。S3 签名 URL 指向当前可达的 guest :9000；CORS preflight 204、真实 ZIP PUT 200、上传确认通过。临时验收项目已删除。协同 WebSocket 经同源 /collab 握手 101；两个客户端 scoped token 鉴权和同步通过。修复 sidecar 缺少 API 前缀、协同端点未启用及 revision webhook 404 后，普通内容 API 可读到已保存文本，从后端持久 Yjs 快照还原出的文本也一致。

Mermaid、D2、PlantUML 三个真实渲染接口均产出有效 SVG，分别记录输出大小。各语言 Worker 已部署并保持运行，本次重点验收 Go/Gin；其他语言的全面正确性验收不在本次样例范围。

## 模型与秘密

DeepSeek 实际英文请求通过，使用 deepseek-flash；运行绑定配置已核对。本地 Ollama bge-m3 实际向量请求通过，维度为 1024。未向 AI 发送中文测试提示。

精确秘密扫描已检查 9093 个源码文件、456 个公开静态文件、API 配置响应及当时的日志和验证产物，没有发现原始 API key。VM 内 key 仅在受限 BUILD 秘密文件中，未输出、提交或传给浏览器。网页登录密码与模型 key 分开处理。

## 开发质量门

Bash/Python 语法、systemd 单元校验、Compose 配置与部署路径硬门通过。完整质量门首次因 Git 中文路径转义误报，设置仓库 core.quotePath=false 后通过；随后母机 Go 1.27.3 与固定 linter 不兼容，按 go.mod 使用 Go 1.25.11 后 lint 为 0 issues。Go 单测暴露 Rust mock LSP 硬编码 Go 路径不存在，已改为当前 PATH 查找并继续复验。完整质量门最终结果见后续补充，不将中间失败写成通过。

当前 VM 未配置 GitHub 凭证，`git ls-remote` 退出 128；未导出其他机器认证，不自动复制 token。提交与推送结果见交付记录。

最终质量门：完整 `make gate` 已退出 0。后端 go vet、固定版本 golangci-lint（0 issues）、构建和 Go 单测均通过，总覆盖率 47.3%，高于 45% 棘轮。前端 lint/typecheck、OpenAPI 漂移、223 个测试文件的 1536 项测试、Next.js 生产构建全部通过。原字体回归用例已调整为真实 WOFF2 完整性与许可证校验。本次未涉及 Studio 相关代码，因此仓库门禁按规则无需 Studio ST；没有设置跳过开关。前端保留上游既有 lint 提示，未将其描述为零警告。

恢复启动的幂等性实测退出 0，已有秘密保持不变，共享访问记录随地址更新。验收产物可从共享 artifacts 中读取；最终源码和静态产物的精确秘密扫描见回执。
