# 现状分析

已检查根及前后端工程规则、领域 context、Docker 路径门禁与测试入口。主栈由 Gin API、Next.js、PostgreSQL/pgvector、Neo4j、Redis、MinIO、Hocuspocus、生成 Worker、多语言分析 Worker、渲染器和监控组成；统一入口使用 Caddy :8000。

旧 Talos 源码干净，保留原处并只读挂载。私有 GitHub 通过现有已认证环境取得完整 bundle，专用 VM 已快进至 main 的 470f4de32c5468fb1c2ef9f8030b17c4fa6e96b9。没有导出 GitHub 凭证。

新 VM 克隆自已停机的 vulcan，身份与 SSH server key 已重新生成，资源扩为 6 CPU、16 GiB、120 GB；根 ext4 已自动扩展。现有共享 clone.log 已保留。Asterion 启动受宿主机并发限制拒绝，未修改其磁盘或认证。

原 Compose 有示例密码和历史 LAN 地址，不能直接作为本次实际入口。需覆盖凭证、MINIO_PUBLIC_ENDPOINT、CORS、容器间 URL 和持久化目录。构建缓存、依赖与数据必须位于源码之外的 BUILD。

恢复后的完整 Gin IR 观测：16,122 节点、8,703 边，7 个根包，26 个字段节点位置指向标准库 net/http/request.go；它们来自 multipartRequest 等命名类型的底层字段。computeFingerprintsForIR 遍历全部声明位置，触发 safeSourcePath 的绝对路径拒绝，任务三次重试仍失败。该拒绝本身正确，不应放宽到读取归档之外。

协同实测：启用配置后，两客户端已通过 scoped token 鉴权并实时同步，但 markdown 落盘等待超时。sidecar 一手日志显示 /internal/space/collab/revision 返回 404；后端仅提供 /snapshot，且该接口已同时支持 ydoc_base64 与 markdown。

本地质量门观测：先后发现 Git 中文路径转义使命名扫描误报、母机 Go 1.27.3 与固定 linter 的导出格式不兼容，以及 Rust mock LSP 测试硬编码不存在的 /usr/local/go/bin/go 导致 EOF。前两项分别用仓库 core.quotePath=false 和当前任务 GOTOOLCHAIN=go1.25.11 解决，不改全局工具链。三个 Rust mock 失败均同源于硬编码路径，和实际 Rust Worker 无关。
