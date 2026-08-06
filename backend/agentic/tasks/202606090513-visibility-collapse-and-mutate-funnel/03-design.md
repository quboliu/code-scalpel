# 03 方案设计

## 子切片

### Slice 2a — mutate 防御收口 + Skill IDOR 修复（backend，安全优先）

**Skill（修 IDOR）**：
- `UpdateSkill`/`DeleteSkill` 增 `actor uuid.UUID` 参数，内部 `if !access.CanMutate(actor, deck.OwnerID) { return ErrSkillForbidden }`，
  替换原 `visibility==system` 检查（system⟹owner=nil⟹CanMutate=false，行为更严且修 IDOR）。
- engine.go 的转发方法 `UpdateSkill/DeleteSkill` 增 actor 参数透传。
- handler.go `UpdateSkillHandler`/`DeleteSkillHandler` 从 auth context 取 userID 传入。
- 更新 session_skill_governance_test：system 仍拒 + **新增"非 owner 改他人私有→拒"用例**。

**DiagramTemplate / DocumentTemplate（纯等价）**：
- `findMutableTemplate` 把 `if visibility==system{forbid}; if owner==nil||owner!=userID{forbid}`
  两段替换为 `if !access.CanMutate(userID, t.OwnerID) { return ErrForbidden }`。
- VisibleScope 加载谓词暂不动（仍 owner∪system），仅收口防御判定。

### Slice 2b — 可见性词表收敛（全栈）

- seed：`*VisibilitySystem` → `*VisibilityPublic`（owner 仍 NULL）；Skill/DocTpl/DiagTpl seed。
- 读 scope：`VisibleScope(uid, System)` 的 sharedValue 改为 public 等价值（收敛后 system 行 visibility=public）。
  *注*：收敛期需保证 seed 重跑（数据可丢）后老 "system" 行不残留——靠重新 seed。
- 枚举：废弃 `*VisibilitySystem`、`DocumentTemplateVisibilityProject`（死档）。
- 前端：~8 处 `visibility==='system'` → `owner_id===null`（徽章/禁编辑/fork 条件）。
- mutate 防御此时已是 owner==nil 判定（2a 完成），与收敛天然一致。

## 关键决策 / grilling 点

1. **owner-only 是否误伤合法流程**：Skill 有 ProjectID（项目绑定副本），项目协作者编辑他人 owned
   的项目 skill 是否是合法流程？baseline 未见此流程。**决策**：owner-only 为默认（IDOR 必须关）；
   协作编辑若确需，另立 collaborator ACL，不靠开着 IDOR。→ 需 codex 独立复核 + live 探。
2. **2a 与 2b 解耦**：2a 不依赖词表收敛（用 owner==nil 判定，今天就成立），可独立先落 + 验证。
   2b 是数据 shape + 前端，风险集中，单独推进。
3. **2b 收敛期一致性**：seed 改 public、read scope 改 public、前端改 owner===null 必须同批，
   否则 system 资产可读性/徽章会瞬断。靠"数据可丢→重新 seed"避免存量迁移。

## 实施顺序

先 2a（安全修复，backend，独立可验）→ live IDOR 复测关闭 → commit。
再 2b（全栈，需 codex grill 词表收敛风险 + 前端协调）。

## 兼容性 / 回滚

- 2a：行为变更（IDOR 关闭 + 防御等价收口）。回滚 = git revert（无 schema 变更）。
- 2b：数据 shape 变更，但数据可丢、靠重新 seed；回滚 = revert + 重新 seed。

## 验证方案

- 2a：单测（system 拒 + 非 owner 拒 + owner 通过）；live：user2 改/删 admin 私有 skill → 403；
  owner 改自有 → 200；system skill 改 → 拒。DiagTpl/DocTpl mutate 等价回归。
- 2b：live 三态 + 前端 system 徽章/禁编辑正确 + 重新 seed 后无残留 system 值。
