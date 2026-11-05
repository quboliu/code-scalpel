# 设计方案

采用原有 Compose 全栈，加专用 VM override 与可重入启动脚本；沿用路径硬门，不绕过 wrapper。相比裸进程部署，此方案保留项目的 Worker/存储/渲染器拓扑并方便继续迭代。保留真实组件，不用 mock 替换验收路径。

BUILD 根为 /home/admin/BUILD，项目状态为 /home/admin/BUILD/projs/code-scalpel。凭证目录 0700、凭证文件 0600；部署 env 由程序读取 key 文件和随机生成的本地秘密，绝不输出值。原始 API key 不提交。

入口为 guest 可达 IP 的 :8000，浏览器 API、SSE 和协同使用同源路由。对象存储签名 URL 使用宿主机实际可达的 :9000。基础设施管理端口限制在 guest loopback，容器内通过服务名互通。

实施切片：先部署基础设施和 Go 主链，接前端及边缘；再补齐生成、协同、渲染、监控与其余语言 Worker；导入固定版本 Gin 并验证分析；最后执行浏览器及 Mac 来源网络验收，记录全部实际结果。

风险包括首轮大镜像下载、ARM64 重型语言引擎兼容性、模型配置与浏览器绝对 URL。按组件顺序构建并限制资源，失败以日志定位，禁止将未通过功能记为成功。模型测试统一英文，避免未经检查的非英文提示发往 AI。

回滚：通过同一 wrapper 停止本次 stack，保留 BUILD 数据及秘密；恢复先前版本配置与镜像。既有 Talos 源码保持不变，无线上迁移及历史重写。

分批发布：先单 VM 和 Gin 样例通过，再扩展真实项目。观察 /health、/ready、容器健康、Worker 指标、任务终态、API 错误、SSE/WS 和磁盘/内存。最终交付只包含已验证地址与功能。

实施前补充：同源 Caddy 在容器网络内直连服务名，避免 Linux host-gateway 与 loopback 绑定的错配。保留项目原有管理服务的 guest 私网端口供宿主机访问，所有示例秘密改为本机随机值；不建立 WAN 转发。DeepSeek 不提供本栈所需的向量接口，因此另外部署本地 bge-m3 embedding 服务，凭证不跨 Provider 使用。

首轮实测变更：Docker Hub 的 minio/minio 与官方 Quay 对应 manifest 均不可用。改为从官方 RELEASE.2025-10-15T17-29-55Z 源码构建 MinIO，并从官方 GitHub 固定 release 下载且核验 mc SHA-256；继续保留 MinIO 与 S3 契约，不引入非官方镜像。

构建期实测补充：前端 npm 脚本已统一经过 Bash runner，但 Alpine builder 未安装 Bash，现补齐。Google Fonts 构建期下载发生 TLS 握手失败，改为打包相同字体家族的官方 OFL 字体，保留许可证并在本地转 WOFF2，避免构建及页面首开依赖 Google 网络。新 VM 添加 4 GiB 持久 swap，避免首次重型构建或并行分析的瞬时内存压力中断 guest agent。

恢复排查：整栈进程在原 VM 启动后已恢复；systemd 失败来自 Compose --wait 将未被引用为 completed dependency 的 minio-init 正常退出（0）视为异常。给 server 增加 minio-init 的 service_completed_successfully 依赖，保留既有存储、memory-init 与 decompiler 依赖。Gin 强制重跑的失败另查实际 job 错误和分析 runner 日志，不再依据任务入口成功推断语义完整。重启后的 DHCP 地址由启动脚本重新写入配置，旧入口不再作为当前地址。

Gin 内存根因：runner 在实际堆用量约 0.5–0.6 GiB 时因 2 GiB RLIMIT_AS 虚拟地址空间限制触发 out of memory；不是容器 OOM。VM overlay 将该进程地址空间上限设为 8 GiB，Go 软堆预算设为 2 GiB，仍保留容器 4 GiB 硬内存和单任务限制。样例导入脚本先在临时容器预热固定 Gin 源码的模块缓存，再由离线分析 runner 使用只含必要依赖的持久缓存。

指纹修复：Go IR 已明确提供根包 FILE 节点，计算指纹时优先使用这份项目文件清单；标准库字段仍保留在语义图中，不再当成上传源文件读取。未提供 FILE 清单的 IR 继续沿用声明位置，其他语言契约保持。对 FILE 节点保留绝对路径与目录穿越的 fail-closed 拒绝；新增测试覆盖真实外部字段位置及危险 FILE 路径，重建 Go Worker 后用 Gin 完整任务作症状验收。

协同部署补齐：原 base Compose 未设置 COLLAB_PUBLIC_ENDPOINT，API 因而禁用协同；sidecar BACKEND_URL 也缺少实际 /api/v1 前缀。VM overlay 明确使用同源 /collab 和带 API 前缀的内部回调，通过临时 Space 文档做 token、同步与快照验收，再删除验收项目。

协同保存修复：定时 revision flush 改发既有 /snapshot 契约，连同编码后的 Yjs 状态和 markdown；显式声明同版本 Yjs 依赖。保持现有 token 权限边界，不添加公共接口。复测要求跨客户端同步、普通内容 API 读取一致，并从后端已保存快照解码出相同文本。

开发质量门可移植性：Rust mock LSP 通过 exec.LookPath 查找当前受控 PATH 的 Go，沿用 GOTOOLCHAIN 固定版本和既有失败断言，不伪造缺失工具或跳过测试。此为测试启动脚本修正，不改变 Rust 分析运行时。

字体已有回归断言仍写死 Google loader 的导入函数名，与已验证的本地字体方案不符。保持 server 边界和原 CSS 变量约束，将该断言改为实际 WOFF2 文件头、声明长度及 OFL 许可证完整性检查；不通过重命名或跳过测试掩盖变化。
