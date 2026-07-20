# 04 风险、灰度、回滚与监控

- **task-id**：202607192147-kimi-uiux-implementation

## 主要风险与控制

| 风险 | 触发面 | 预防/发现 | 处理 |
|---|---|---|---|
| 污染 `main` | 任意写入/Git 操作 | 每次写入前验证 active branch；冻结并反复比较 `main`/`origin/main` hash | 立即停止，不对 main 做 reset；审计 reflog 与工作树后再决定恢复方式 |
| Kimi 越界或批量误改 | 大上下文、多文件修改 | prompt 文件白名单、禁止 Git/Docker；每批 `git status` 与 diff scope guard | 不接受该批，精确退回修复；必要时只恢复本批已确认由 Kimi 造成的文件 |
| session 上下文膨胀 | 长评审、旧批次和其他 lane 混入 | 共识 session 一次性封存；实施每批新开短 session，只提供相关评审摘录和源码白名单 | 结束该 session；以新 session 和缩窄 prompt 继续，不让旧上下文主导代码 |
| worktree/branch 串线 | 多 lane 并行 | 每次写入前核对 worktree 路径、active branch、集成基线和文件 owner；子分支名带 task-id/lane | 立即停止该 lane，审计 status/reflog；不对 main reset，不盲目搬运改动 |
| 并发压满 CPU/内存 | 最多 3 个 Kimi + 测试/build | 默认 1—2 个 Kimi，硬上限 3；实时看负载；所有 CPU 重门禁串行 | 不启动第 3 个或等待当前 session 结束；测试/build 不与其他重任务重叠 |
| 三 lane 改同一共享文件 | messages/globals/hf/全局路由 | 共享文件归集成 owner；lane 只写独立 i18n 请求清单 | 拒收越权 diff；由集成 owner 统一实现，不在 merge 时赌自动冲突处理 |
| 功能退化 | UI 重构、共享组件迁移 | 评审文档逐项映射、现有行为测试、真实用户路径 | 同一共享 owner 根修，禁止调用点 workaround |
| Studio 写路径破坏 | T5 | COVERAGE 登记、ST smoke/full、真实栈 fail-closed | 不 cutover；修复并保留回归用例 |
| 鉴权/导航断链 | T2/T4 | 旧 URL、query、redirect/rewrite、恶意 from e2e | 逐规则回滚或修正，不用隐藏错误替代 |
| 镜像 cutover 失败 | 容器启动、运行时 env、后端连接 | 预构建、隔离端口真实后端 smoke、记录旧 image ID/tag | 将回滚 tag 重新指向 `code-scalpel:latest` 并只重建 frontend service |
| 页面视觉覆盖不足 | 41 页及动态数据页 | 权威 route 集合、真实数据实例、桌面/移动截图、DOM/console | 缺一页即不交付；回到对应切片修正 |

## 灰度策略

1. 不在 `:3000` 上边构建边试；新镜像先以唯一 task tag 构建。
2. 在宿主隔离端口 `3108` 启动一次性候选容器，复用正式后端连接配置但不改正式容器。
3. 在候选容器完成公开路由、鉴权、代表性动态页和 console/DOM smoke；不通过则销毁候选容器并继续修复。
4. 用户已授权最终直接替换，因此通过预部署门禁后只重建 Compose `frontend` service；不重建 draw.io 或后端栈。

代码层灰度先于镜像灰度：每条 worktree lane 必须独立验证并合回集成分支，只有集成门禁全绿才进入镜像阶段；未合格 lane 不以部分实现进入候选镜像。

## 回滚策略

cutover 前记录当前容器 ID、image ID、image config 与 Compose project/service，并给旧 image ID 添加 `rollback-202607192147-kimi-uiux-implementation` tag。回滚时：

1. 将 rollback tag 重新标记为 `code-scalpel:latest`。
2. 使用本仓 Compose 只重建 `frontend` service，不触碰 draw.io/后端/数据卷。
3. 验证 `:3000`、`:8000`、容器状态和关键页面。

回滚命令在取得准确 image ID 后才落盘，禁止用未解析变量、通配符或 broad delete。

## 部署后监控

- 容器状态、restart count 与最近日志无启动错误。
- `:3000` 和 `:8000` 的首页、登录、404、至少一个真实 dashboard 页面返回并可交互。
- 浏览器无 hydration、React key、未捕获异常或 API base 错配。
- 后端 `/ready` 保持健康；前端替换不得重启后端。
- 观察窗口内若出现启动循环、主要路由不可达、鉴权断裂或大量 console error，立即按固定 tag 回滚。
