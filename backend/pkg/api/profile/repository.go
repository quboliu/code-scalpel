package profile

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository defines the persistence operations Service needs for pprof
// profile uploads. Service depends on this interface rather than a concrete
// *gorm.DB so data-access details stay out of the profile business logic and
// can be swapped (e.g. for tests).
type Repository interface {
	// FindProjectByID loads a project by id so Service can authorize the caller
	// against the project owner.
	//
	// 这个 seam 是 task 202607120521 补的。在此之前 profile 包**拿不到 project 的
	// owner**，因此根本无法做授权——三个端点全是 BOLA/IDOR（评审 R1，已亲验坐实：
	// 全新注册用户可读任意他人 project 的 pprof）。授权缺失的根不在 handler 忘了写
	// if，而在数据访问层压根没开这条查询——这是补授权的前置条件。
	//
	// Callers should use errors.Is(err, gorm.ErrRecordNotFound) to detect a
	// missing project.
	FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error)

	// CreateProfile persists a new profile upload, populating generated
	// fields (id, timestamps) on the passed struct.
	CreateProfile(ctx context.Context, record *models.ProfileUpload) error

	// ListProfilesByProject returns projectID's profile uploads ordered by
	// created_at descending.
	ListProfilesByProject(ctx context.Context, projectID uuid.UUID) ([]models.ProfileUpload, error)

	// FindProfile loads the profile upload identified by (profileID,
	// projectID). Callers should use errors.Is(err, gorm.ErrRecordNotFound)
	// to detect a missing profile.
	FindProfile(ctx context.Context, profileID, projectID uuid.UUID) (*models.ProfileUpload, error)
}
