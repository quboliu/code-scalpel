package agent

import (
	"sync"

	"github.com/google/uuid"
)

// UserRole defines user roles for tool access control.
type UserRole string

const (
	RoleAdmin   UserRole = "admin"   // Full access, all risk levels
	RoleAnalyst UserRole = "analyst" // All tools, up to RiskMedium
	RoleViewer  UserRole = "viewer"  // Read-only tools only (RiskNone)
)

// roleMaxRisk defines the maximum allowed risk level per role.
var roleMaxRisk = map[UserRole]RiskLevel{
	RoleAdmin:   RiskHigh,
	RoleAnalyst: RiskMedium,
	RoleViewer:  RiskNone,
}

// ToolPermission is a per-user or per-role tool access override.
type ToolPermission struct {
	UserID   uuid.UUID // zero = applies to role
	Role     UserRole  // empty = applies to user
	ToolName string    // "*" = all tools
	MaxRisk  RiskLevel // maximum risk allowed
	Allowed  bool
}

// PermissionStore manages tool access permissions.
// It supports role-based defaults with per-user overrides.
type PermissionStore struct {
	mu          sync.RWMutex
	overrides   []ToolPermission // per-user overrides
	userRoles   map[uuid.UUID]UserRole
	defaultRole UserRole
}

// NewPermissionStore creates a permission store with default role.
func NewPermissionStore(defaultRole UserRole) *PermissionStore {
	return &PermissionStore{
		userRoles:   make(map[uuid.UUID]UserRole),
		defaultRole: defaultRole,
	}
}

// SetUserRole assigns a role to a user.
func (ps *PermissionStore) SetUserRole(userID uuid.UUID, role UserRole) {
	ps.mu.Lock()
	defer ps.mu.Unlock()
	ps.userRoles[userID] = role
}

// GetUserRole returns the role for a user, falling back to default.
func (ps *PermissionStore) GetUserRole(userID uuid.UUID) UserRole {
	ps.mu.RLock()
	defer ps.mu.RUnlock()
	if role, ok := ps.userRoles[userID]; ok {
		return role
	}
	return ps.defaultRole
}

// AddOverride adds a per-user tool permission override.
func (ps *PermissionStore) AddOverride(perm ToolPermission) {
	ps.mu.Lock()
	defer ps.mu.Unlock()
	ps.overrides = append(ps.overrides, perm)
}

// CanExecute checks if a user is allowed to execute a tool at the given risk level.
func (ps *PermissionStore) CanExecute(userID uuid.UUID, toolName string, risk RiskLevel) bool {
	ps.mu.RLock()
	defer ps.mu.RUnlock()

	// Check per-user overrides first (most specific wins)
	for _, o := range ps.overrides {
		if o.UserID == userID && (o.ToolName == "*" || o.ToolName == toolName) {
			if !o.Allowed {
				return false
			}
			return !RiskAtLeast(risk, o.MaxRisk) || risk == o.MaxRisk
		}
	}

	// Fall back to role-based check
	role := ps.defaultRole
	if r, ok := ps.userRoles[userID]; ok {
		role = r
	}

	maxRisk, ok := roleMaxRisk[role]
	if !ok {
		return false
	}

	return riskOrder[risk] <= riskOrder[maxRisk]
}

// NeedsConfirmation returns true if the risk level requires user confirmation.
func NeedsConfirmation(risk RiskLevel) bool {
	return RiskAtLeast(risk, RiskMedium)
}
