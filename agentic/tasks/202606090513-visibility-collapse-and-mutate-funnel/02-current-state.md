# 02 现状分析（一手复核 + live 证据）

## 三处 mutate 防御的真实逻辑

### Skill（pkg/agent/session.go:268-289）— 有 IDOR
```go
func (s *SessionStore) UpdateSkill(id uuid.UUID, updates map[string]any) error {
    ... First(&deck, "id = ?", id)
    if deck.Visibility == models.SkillVisibilitySystem { return "cannot edit system..." }
    return s.db.Model(&deck).Updates(updates)   // ← 无 owner 校验！
}
// DeleteSkill 同样只挡 system，无 owner 校验
```
- 方法签名不收 userID。handler（agent/handler.go:515 UpdateSkillHandler / 575 DeleteSkillHandler）
  也不取 userID、不校验 owner。
- **live IDOR 证据**：user2 PUT admin 私有 skill → 200 + 篡改成功（已坐实，探针已清理）。

### DiagramTemplate（pkg/api/diagramparadigm/service.go:85-103）— 已双重，system 检查冗余
```go
findMutableTemplate: VisibleScope(owner∪system) 加载，然后
  if t.Visibility == system { forbid }          // ← 冗余
  if t.OwnerID == nil || *t.OwnerID != userID { forbid }   // ← 已覆盖 system(owner=nil)
```
→ 等价于 `if !access.CanMutate(userID, t.OwnerID) { forbid }`（纯等价收口）。

### DocumentTemplate（pkg/api/doccreation/distill.go:594-612）— 同 DiagTpl 结构，等价收口。

## system ⟺ owner=NULL（Slice 2 baseline 已证）

- Skill/DiagTpl/DocTpl：seed 把内置资产写 visibility=system + owner_id=NULL（不赋 OwnerID）；
  用户创建路径写 visibility=private + owner_id=userID。等价严格成立。
- Project 例外（允许 public+owner=NULL 的 market 语义）→ 不在收敛范围。

## 可见性词表消费面（baseline）

- 读过滤：已在 Slice 1 收口进 access.VisibleScope（sharedValue 传各自 System 常量）。
- mutate 防御：本切片处理（上述 3 处）。
- DocumentTemplate "project" 档：端到端零写零读（前端 "project" 是 SpaceItem 非 DocTemplate）→ 可废。
- 前端 ~8 处按 `visibility==='system'` 做徽章/禁编辑/fork 条件（decks/skills/DiagramParadigmWorkspace）
  → 收敛后须改判 `owner_id===null`（DTO 已返回 owner_id）。
- seed_skills.go 等把内置资产写 system → 收敛后改写 public（owner 仍 NULL）。

## CanMutate 现状（pkg/api/access/policy.go）

`CanMutate(actor, owner *uuid.UUID) = owner != nil && *owner == actor` —— owner=NULL（平台）
恒返回 false（不可改），正是 mutate 防御所需。Slice 2a 直接复用。
