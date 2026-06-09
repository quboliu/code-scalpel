# 05 交付总结与闭环

## 任务

深水大块 B（ADR 0013）Slice 2：写/mutate 侧鉴权收口 + 可见性词表二元收敛。

## 已完成

### Slice 2a — mutate 防御收口 + Skill IDOR 修复（commit 9d991652）
- **坐实并修复真实 IDOR**：Skill UpdateSkill/DeleteSkill 原只挡 visibility==system、无 owner
  校验、签名不收 userID，handler 也不校验 → 任意登录用户可改/删他人私有 skill（live 实锤
  user2 PUT admin skill→200+篡改）。修为 owner-only 走 access.CanMutate，handler 取 userID 传入返 403，
  新增 TestUpdateSkillRejectsNonOwner。
- DiagramTemplate/DocumentTemplate findMutableTemplate 等价收口 CanMutate（去 visibility==system 冗余）。
- access 模块现覆盖读（Slice 1）+ 写（2a）两侧。

### Slice 2b — 可见性词表二元收敛（commit 352fec72 后端 + 80ff4284 前端）
- migration MigrateVisibilityCollapse 幂等转存量 system→public、死档 project→private。
- 26 文件 *VisibilitySystem → *VisibilityPublic（seed/read-scope/fork/borrow）；models 新增
  DocumentTemplateVisibilityPublic、删 3 个 System 常量 + 死档 Project 常量、默认 system→public。
- 前端 13 处 visibility==='system' → !owner_id（平台资产判定）+ 类型联合去 system。
- 平台内置资产现统一为 visibility='public' + owner_id=NULL，平台性由 owner_id IS NULL 承载。

## 关键决策（把关记录）

1. **IDOR owner-only**：是行为变更（越权可改→owner-only）。复核确认无合法的"非 owner 编辑"
   流程（Skill 协作编辑未实现）；owner-only 为正确默认，协作如需另立 ACL，不靠开着 IDOR。
2. **mutate 防御转 CanMutate 等价性**：依赖 system⟺owner=NULL（baseline 证实 Skill/DiagTpl/DocTpl 成立）。
3. **system→public 收敛**：平台性结构化为 owner=NULL（单一真理源），消除 magic "system" 枚举值。
   Space 的 project-内共享语义形状不同，本切片不碰（保留 SpaceVisibilityProject）。
4. **前端 !owner_id 等价**：API omitempty 对平台资产省略 owner_id，故 !owner_id ⟺ 原 visibility==='system'。

## 高风险（P 级）附加

- **风险**：① IDOR 修复误伤合法流程 → 已复核无此流程 + live 三态验证。② 词表收敛漏改某消费端 →
  build 编译保证 + grep 残留 0 + live 平台资产可读/不可改验证。
- **回滚**：2a/2b 代码 git revert；2b 数据靠重新 seed（数据可丢）。migration 幂等。
- **灰度/监控**：鉴权路径，观察 403/200 比例；平台资产列表数无异常突变。
- **数据迁移安全**：用户已声明线上为可丢 seed 数据，migration 幂等 + 重新 seed 兜底。

## 闭环结论

**Slice 2 闭环。** access 收口读+写两侧；可见性词表收敛为北极星二元 + owner=NULL=平台，全栈一致。
顺带修复一个真实 IDOR。

## 后续（B 大块剩余 backlog）

- Slice 3：Document 两级 owner（created_by + collection.owner）拆分（真实结构债）。
- Slice 4：publish 指针形态统一（version_no int vs revision_id uuid）。
- Slice 5：fork/reference 双轨对称（Document reference 补快照兜底）。
- IR-C：fail-closed 升级 gated on TS 路径 dup 验证。
- 前端 system 徽章可做一次 puppeteer 浏览器 spot-check（当前为逻辑+数据形态等价验证）。
