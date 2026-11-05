# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Tart list/get/clone/set/run/exec | 检查母机、建立持久 VM、更新身份与资源 | 新 VM 正常启动；Asterion 被宿主机并发限制拒绝 |
| 2 | GitHub connector、未认证 GitHub API | 确认仓库入口 | 私有仓库返回 404，无源码泄露 |
| 3 | 已认证环境 gh repo view/clone、git bundle | 获取最新 main，不导出认证 | 完整 bundle 校验通过，快进至 470f4de32 |
| 4 | make hooks、Git identity 配置 | 建立本地工程纪律 | 已安装根 hooks，身份为 quboliu |
| 5 | 官方 Docker APT 源、systemd-run | 在 VM 安装 Docker 和 Compose | 成功；独立 cgroup 限制内存 |
| 6 | 标准输入传输指定 key | 安装 BUILD 受限文件 | 成功，未显示内容 |
| 7 | Docker/DeepSeek/Gin 官方文档 | 核对安装、Provider 和样例入口 | 已阅读第一方资料 |
| 8 | DeepSeek /models 认证探针 | 核对 Provider 当前模型 | 成功；deepseek-flash、deepseek-v4-pro；未输出 key |
| 9 | git clone Gin v1.12.0 | 固定可复验样例 | 73726dc606796a025971fe451f0aa6f1b9b847f6 |
| 10 | prepare-vm-deployment.py、vm-deploy.sh config --services | 生成受限 env 并验证完整 Compose | 配置解析结果见实际输出；原始 env 不输出 |
| 11 | vm-deploy.sh pull、官方 registry manifest | 拉取默认基础镜像 | MinIO 镜像不存在，首批 pull 被中止；记录后改官方源码构建 |
| 12 | systemd-run 并行 I/O 下载与顺序构建 | 启动完整栈首轮准备 | 镜像最终准备完成；原始日志保留 BUILD，查看前经过精确秘密脱敏 |
| 13 | Docker build 前端 | 首轮依赖安装 | npm registry 空闲超时；增加重试、超时并限制连接数，沿用官方 registry 与下载缓存 |
| 14 | MinIO/mc 构建与 SHA-256 | 源码编译与官方客户端下载验证 | MinIO 编译成功；mc checksum 文件引用不同文件名，修正输入文件名映射后重验 |
| 15 | guest 网络探针、SSH SOCKS、Mac curl 请求 | 核查 Mac 验收可执行范围 | 管理节点直达 guest 成功；Mac SSH 禁止转发且仅允许 Tart，不能把该结果称为 Mac 本机验收 |
| 16 | Joern 下载与公开 GitHub digest | 下载重型分析引擎 | 保留已有部分；并发下载发生 GnuTLS 握手中断，改为刷新官方 CDN 链接并恢复；校验前不记成功 |
| 17 | 同源入口 GET / 与 /ready | 验证 Web 与 API | 首页 200；PG/Neo4j connected，API ready |
| 18 | 用户在 Mac 浏览器实际打开入口 | 宿主机访问验收 | 用户明确确认能正常打开 Code Scalpel 首页 |
| 19 | Gin bootstrap 及真实 API 读取 | 上传固定源码并分析、读取 gin.go 和图谱 | 上传 248804 字节，源码树 130 文件、17 目录，gin.go 27227 字符；初轮成功状态的 API 枚举为 analyzed |
| 20 | Chromium 真实浏览器 | 登录、Codeset 列表、源码和图谱页面 | 全部通过，无 pageerror、无失败 HTTP 响应；截图保存 BUILD |
| 21 | 英文 DeepSeek 请求与运行配置核对 | 验证真实模型连接 | deepseek-flash 成功；各 Agent binding 均绑定该模型；原始 key 不输出 |
| 22 | 源码与 Worker 日志追查 | 查明 Gin 根包缺失原因 | Go loader 强制离线、初轮跳过 3 包；增加 BUILD 持久模块缓存并预热全部 7 包后强制重跑 |
| 23 | MinIO init 日志与无 TTY 启动修复 | 修复完成状态检查 | mc restart 需要 TTY；改 CORS env + 幂等建桶，不再调用交互重启 |
| 24 | 用户要求关闭 VM | 保存检查点与未闭环事项，执行正常 poweroff | 保留全部源码、秘密、数据、缓存与日志；停机状态另行核对 |

| 25 | Tart get/ip/run/exec，启动原有 VM | 恢复专用环境 | running；新地址 172.20.96.122，保留原磁盘与全部数据 |
| 26 | systemctl、Compose config/ps 与完成依赖修复 | 排除正常 init 退出导致的误失败 | active/enabled；25 常驻服务，3 初始化任务退出 0 |
| 27 | Ollama 实际 embeddings HTTP 请求 | 向量链路验收 | bge-m3，1024 个有限维度，通过 |
| 28 | Go Worker 完整日志与独立 runner IR 捕获 | 定位 Gin 重跑错误 | 先证明 RLIMIT_AS OOM，再证明 26 个标准库字段位置引起指纹拒绝；独立诊断输出首次权限不足，调整本次产物所有权后读取 |
| 29 | bootstrap 依赖预热、Docker Worker 重建、真实 API 强制分析 | 修复并验证完整 Gin | 7 个根包；任务 4f9a585f-de35-4d41-a9de-35d923ca0303 success；Engine 与 ServeHTTP 均有源码位置 |
| 30 | Go 指纹回归用例 | 验证外部字段与路径拒绝 | 修复前红，修复后绿；仍拒绝危险 FILE 路径 |
| 31 | CORS preflight、S3 签名 PUT、upload-complete | 验证浏览器上传链路 | 204、200、success；临时项目已删除 |
| 32 | 两个 Hocuspocus 客户端、内容 API、持久快照还原 | 验证协同鉴权与保存 | 首轮同步成功但保存 404；补齐配置并修复 webhook 后全部通过 |
| 33 | Chromium 浏览器重新登录和查阅 | 当前地址症状验收 | 登录、gin.go、图谱、ServeHTTP 搜索通过；无页面错误和失败 HTTP |
| 34 | 用户 Mac 浏览器访问 | 当前宿主机链路 | 首页可达；用户随后澄清尚未登录，未将回复记为登录通过；已单独提供测试账密 |
| 35 | 实际 SVG 渲染请求 | 检查 Mermaid、D2、PlantUML | 临时验证器使用不存在的 frontend 镜像标签先失败；改用已部署容器内 Node 后三项通过 |
| 36 | 精确 API key 泄露扫描 | 检查源码、公开静态产物、API 响应和日志 | 无命中；仅输出计数与布尔值 |
| 37 | make deployment-path-test、make gate | 开发质量门 | 路径门通过；中文路径转义和 Go 版本不匹配已修正，继续核对完整质量门终态 |
| 38 | Rust mock EOF 的独立诊断与 go test | 修复测试工具路径 | 证实缺少硬编码 Go；诊断 stderr 发现编辑时误加入嵌入源码的未使用 import，删除后复验 |
| 39 | Bash/Python 语法、systemd-analyze verify、Compose config | 验证新增部署入口 | 全部通过，未打印 env 原文 |
| 40 | Git identity、diff --check、ls-remote | 准备提交与核对远端能力 | 作者和提交者均 quboliu；无空白错误；当前 VM 无远端认证，ls-remote 128 |

| 41 | 修正字体资源断言后完整 make gate | 最终质量门 | 退出 0；Go 覆盖率 47.3% > 45%；前端 223 文件、1536 测试、生产构建通过 |
| 42 | vm-service-start.sh 幂等重入 | 验证恢复流程不会轮换秘密 | 退出 0；既有设置不变，共享访问记录一致 |
| 43 | 最终精确秘密扫描、diff --check、本地 Git commit | 保存可继续迭代的本地版本 | 扫描 9095 个源码文件、456 个公开静态文件均无 key；质量门已通过，使用 quboliu 身份提交，远端无认证未推送 |
| 44 | git diff --cached --check | 提交前校验新增许可证 | 上游 OFL 的 CRLF 与行末空白导致首次失败；只规范空白并断言文字相同，复查后提交 |
