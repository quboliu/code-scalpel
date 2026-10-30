# 方案
保留统一 wrapper 和源码/BUILD 分离，不绕过路径门禁。默认 BUILD 根使用 XDG_STATE_HOME（否则 HOME/.local/state）下的 code-scalpel-build；CS_BUILD_ROOT 可显式覆盖，项目根默认 projs/code-scalpel，显式项目根必须在 BUILD 内。拒绝相对根路径、根目录、源码与 BUILD 的包含/重叠；realpath 后继续检查 symlink 逃逸。Compose 模板要求 wrapper 注入项目根，避免另一份硬编码默认。

实施：路径入口与回归测试 → 官方 Docker 安装及 Go/npm 依赖 → 小型持久依赖栈与本地二进制/前端 → HTTP 与业务烟测。源码不放 node_modules；运行状态与凭据放 BUILD，凭据不提交。先本 VM 验证，其他环境按显式 CS_BUILD_ROOT 迁移；不会搬移或删除已有数据。回滚可恢复脚本并显式使用旧路径，停本 VM 服务不影响其他环境。观察磁盘、内存、容器健康及 API 日志。完整生产栈、全部语言分析器和真实 LLM 不属于依赖安装验收。

## 用户授权的 lint 收尾
用户明确要求修复剩余4条 lint。图谱版本装载循环改为索引读取，保留 map 值类型和赋值语义，避免 range 中间变量复制；测试中的三处英文文本统一 canceled，不修改状态常量或业务行为。用完整质量门验证，复用现有行为测试。
