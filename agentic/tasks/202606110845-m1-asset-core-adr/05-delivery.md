# 交付总结：ADR 0019 统一资产内核（M1 设计阶段）

**状态：已交付待拍板（ADR status=proposed，实施未开始）**

## 结论

- 盘点证实三套各表的真实损害面比概设预估更大：除已知的发布机制三分裂外，新发现 Document owner 双字段分裂（created_by vs collection.owner_id，发布鉴权只看前者）、Routine `user_id` 命名孤例、CopySkill 拷贝断血缘、Routine fork 字段无实现、范式/Skill 发布无草稿隔离。
- ADR 0019 选定方案 B（同构列收敛 + pkg/assets 内核统一谓词与流程），否决物理总表（JOIN 税）与维持现状。
- 六条语义铁律：builtin=平台账户持有（废除 owner NULL）、public⟺快照发布（版本化资产）、范式补草稿隔离、Document owner 直挂（collection 降级纯组织层）、fork 统一（命名/幂等/血缘）、Routine 改名 owner_id。
- 迁移七步幂等 + 事务回滚 + 对等断言内置（行数 / 新旧谓词公开集合 / Market 计数三重）；fail-closed，断言失败即中止启动。
- 实施切片 S1–S6 已划定，待拍板后出薄执行单开工。

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | subagent(Explore, sonnet) 资产模型盘点 | 字段级现状证据 | 成功（首次派发被用户中断以补充重构原则，重派成功） |
| 2 | subagent(Explore, sonnet) M7 布局取证（后台，支线） | 并行支线现状 | 成功，落盘于 202606110846-m7-layout-recon |
| 3 | Write ADR 0019 + git commit/push | 落盘 | 成功 |
