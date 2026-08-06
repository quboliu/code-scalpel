# 交付总结：ADR 0019 统一资产内核（M1 设计阶段）

**状态：已闭环（ADR accepted → S1-S7 实施完成 → live 迁移与冒烟全过）**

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


## 实施闭环补记（2026-06-11）

- S1（opus）+ S2-S7（codex gpt-5.5 xhigh 串/并行混合）全部完成，主会话负责切片设计、边界粘合、diff 审查与全部验证；main `2027ecbe..5fc49bdf` 共 12 个 commit。
- live 部署采用「不备份、带 seed 数据原地迁移」（用户决策）：fail-closed 断言两次正确拦截 AutoMigrate 预填类缺陷（step03/04 防重条件、step05 HasColumn 早退），两次修复后六步迁移落账，全部不变式成立。详见 04-verification.md。
- 遗留 follow-up：①PublishedVersionID 缺 FK/索引（polish，随 M7 或下次 schema 触碰补）；②Market 的 codeset/范式 tab 当前无公开项属数据现状非缺陷；③composerctx 局部谓词已收敛但 S6 报告建议的 owner/module scope 进一步封装留待后续。

M1 关闭。下一里程碑：M2 事实层出口与四产物（术语册引擎）。
