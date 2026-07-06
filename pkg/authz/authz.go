// Package authz 是全站授权的单一 choke point。
//
// 设计意图（架构评审 R1 / A3）：把「谁能对什么资源做什么」的策略从散落在各
// service 的 `resource.OwnerID != userID` 手写比较，收敛到一个 Can 决策点。
// 好处：① 加 org 成员 / 角色 / 配额只改 Can 一处，不再逐站点补丁；② 授权逻辑
// 集中可审计；③ 漏检风险从「N 个站点各写各的」降为「一个函数写对」。
//
// 删除测验：删掉 Can，owner / public / collaborator 的策略就会重新散回每个
// 调用点——它把策略复杂度集中了，是一个深模块。
//
// 现阶段策略仅实现 owner-only（+ public-read / collaborator 扩展点），与收敛前
// 的 `OwnerID != userID` 逐字等价；Subject / Action 维度为 org / RBAC / 配额预留。
package authz

import "github.com/google/uuid"

// Subject 是发起访问的主体。当前只含 UserID；OrgID / Roles 等维度为 Phase 2
// 的 org / RBAC 预留（加在这里，Can 里消费，站点无需再改）。
type Subject struct {
	UserID uuid.UUID
}

// User 用用户 id 构造主体。
func User(userID uuid.UUID) Subject { return Subject{UserID: userID} }

// Action 是对资源的操作意图。owner-only 资源下 action 不影响结果（所有者全权），
// 但它是 seam 契约的一部分：当资源实现 PublicReadable / Collaborative 时，Can
// 按 action 门控（如 public 资源只放行 read）。
type Action string

const (
	ActionRead   Action = "read"
	ActionWrite  Action = "write"
	ActionDelete Action = "delete"
)

// Resource 是被授权对象的最小契约：谁拥有它。
type Resource interface {
	ResourceOwner() uuid.UUID
}

// PublicReadable 是可选扩展：公共可见资源允许任何主体 read。
type PublicReadable interface {
	Resource
	IsPublic() bool
}

// Collaborative 是可选扩展：协作者按角色获得访问（doc 模块 ACL 的未来接入点）。
// role 约定："viewer" 只读、"editor" 读写；未知角色不放行。
type Collaborative interface {
	Resource
	CollaboratorRole(userID uuid.UUID) (role string, ok bool)
}

// Can 是授权决策的单一入口。
//
// 策略顺序：
//  1. 所有者对自己的资源有全权（覆盖当前全部 owner-only 站点，行为等价）；
//  2. 公共资源放行 read；
//  3. 协作者按角色放行；
//  4. 其余一律拒绝（fail-closed）。
func Can(s Subject, a Action, r Resource) bool {
	if r == nil {
		return false
	}
	// 1) 所有者全权。零值 owner（未设置）不匹配零值 subject 视为拒绝——
	//    避免「两个都没填」意外放行。
	if owner := r.ResourceOwner(); owner != uuid.Nil && owner == s.UserID {
		return true
	}
	// 2) 公共资源允许 read。
	if a == ActionRead {
		if pr, ok := r.(PublicReadable); ok && pr.IsPublic() {
			return true
		}
	}
	// 3) 协作者按角色。
	if c, ok := r.(Collaborative); ok {
		if role, ok := c.CollaboratorRole(s.UserID); ok {
			return roleAllows(role, a)
		}
	}
	return false
}

// roleAllows 把协作者角色映射到允许的 action。
func roleAllows(role string, a Action) bool {
	switch role {
	case "editor":
		return true // 读写删全放行
	case "viewer":
		return a == ActionRead
	default:
		return false
	}
}

// owned 是纯 owner-only 的资源视图，供最常见的收敛站点使用：
//
//	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(row.OwnerID)) {
//	    return ErrNotAuthorized
//	}
type owned uuid.UUID

func (o owned) ResourceOwner() uuid.UUID { return uuid.UUID(o) }

// Owned 用 owner id 构造一个 owner-only 资源。
func Owned(ownerID uuid.UUID) Resource { return owned(ownerID) }
