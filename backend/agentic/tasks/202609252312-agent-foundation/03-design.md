# 设计方案

## 取舍与最小切片

保留 PG/GORM 与当前 Engine，深化已有 Module 的 Interface 契约，不引入消息中间件、新表或通用工作流平台。用户已选择先补产品底线并深挖 Agent 执行，候选对照沿用上一轮临时 HTML 报告。

### A：Skill 授权（独立切片）

HTTP 列表必须从认证 actor 派生 owner∪public 范围，过滤参数只能收窄不能扩权；无身份 fail-closed。详情使用 actor-scoped 查询。执行入口除取得 Skill 外还需在 Engine 的 RunSkill/RunSkillGlobal 验证 actor 可用该 Skill，避免其他内部入口绕过。现有无作用域读取可留作可信内部管理，不作为用户入口。按项目既定 public/owner 语义，不能误改为所有 Skill 只有 owner 能使用。

测试 HTTP A/B 主体、默认/all/target/engine 参数，以及私有 run 拒绝前不创建 session、公开 Skill 正常访问。复用资产 Scope；不在本次扩展项目协作权限模型。

### B：公开 Diagram 引用（独立切片）

同一读取 Seam 同时选择可见对象和允许的内容版本；owner 保留最新草稿视图，非 owner 只能使用指针对应且属于同 Diagram 的冻结版本。public 无发布指针/丢失版本时 fail-closed，不能悄悄 fallback 草稿。为 Composer 和 doccreation 保持现有输入输出形状，复用一个读取 Implementation/Adapter，避免再复制快照选择规则。

测试发布 v1 后编辑 v2，两入口 outsider 都为 v1、owner 为 v2，private/损坏引用不泄露。具体复用位置在核实现有模型后确定，不更改发布流程。

走查补充：Market 是独立 public 图出口，也必须做冻结快照投影；普通 Diagram Get/List 对缺失/跨图发布指针要 fail-closed。保留既有受信平台 builtin 与 legacy NULL-owner builtin 的无版本读取约定，不能仅靠可伪造的 source_kind 放行。该例外不推广给用户图。新增 `pkg/diagramvisibility` 集中引用/Market 投影，原 diagramset 批量读也校验发布版本所属图。

### C：Agent 终态与同进程取消（主切片）

- SetRunning 只允许 pending→running；success/failed/cancelled 只允许活动态→终态，以数据库条件 UPDATE 为判定点。错误或 0 行不得继续宣布一个未持久化的终态。
- cancel 与 complete 竞争，先成功落库的终态获胜。重复取消幂等，但不能把已成功会话改为 cancelled。
- Engine 在异步工作可运行前注册 cancel handle，工作完成时注销；用户取消先落库，确认 cancelled 后再调用 handle。这样同时覆盖“开始前取消”和“调用中取消”。异步工作仍不绑定 HTTP 请求断开。
- 统一终态事件生成：不得在 CAS 失败时仍发送 success/failed。对已经 cancelled 的运行保留 cancelled，不写 failed；事件只能报告已保存状态或明确存储错误。
- native/card 路径使用同一取消规则；对子 Agent 与编排路径作调用点审查，不声称本轮实现跨进程 fencing 或全运行持久恢复。

实施细化：注册在 execute 方法入口、pending→running CAS 之前即可闭合“goroutine 开始前已取消”的窗口；无需让每个 HTTP 入口重复注册。若取消先发生，则开始 CAS 被拒；若执行先进入，则句柄已存在。broadcaster 对终态后的事件不再覆盖/续发，并使非阻塞发送与 Unsubscribe 的 close 使用同一互斥保护，避免新增取消并发暴露 send-on-closed-channel 窗口。缓存仍有界，不承诺跨重启事件日志。

回归包括 store 层终态矩阵、scripted producer 在返回前取消、阻塞 provider 观察 ctx.Done，以及并发句柄注册/注销 race。没有撤销外部已完成副作用的承诺。

## 高风险控制

风险：收紧访问可能使依赖越权全量列表的旧客户端行为改变；终态条件更新可能暴露过去被忽略的调用顺序；SQLite 测试不覆盖 PG 故障。没有 schema 改动；保持合法 owner/public 访问及正常成功路径。

发布建议：先隔离测试、再 staging 两用户与流式取消冒烟；观察 403/404、终态冲突、取消延迟和资源释放。不自动操作线上。回滚使用后续可恢复提交，不改写历史；访问控制问题不能以恢复公开私有数据的方式回退，应关闭受影响入口。未完成真实 PG/部署验证前不标“可发布”。

## 验证顺序

复现原症状→明确假设与控制变量→最小实现→同测试转绿→相关包和 race→受影响服务编译→make gate→文档证据同步。保持变更范围小；若某切片无法取得可信复现，则记录为未闭环，不猜改。
