package auth

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository defines the persistence operations Service needs for user
// accounts. Service depends on this interface rather than a concrete
// *gorm.DB so data-access details stay out of the auth business logic and
// can be swapped (e.g. for tests).
type Repository interface {
	// FindUserByEmail loads the user with the given email. Callers should
	// use errors.Is(err, gorm.ErrRecordNotFound) to detect a missing user.
	FindUserByEmail(ctx context.Context, email string) (*models.User, error)

	// CreateUser persists a new user, populating generated fields (id,
	// timestamps) on the passed struct.
	CreateUser(ctx context.Context, user *models.User) error

	// FindUserByID loads a user by id. Callers should use
	// errors.Is(err, gorm.ErrRecordNotFound) to detect a missing user.
	FindUserByID(ctx context.Context, userID uuid.UUID) (*models.User, error)

	CreateSession(ctx context.Context, session *models.UserSession) error
	FindActiveSessionByTokenHash(ctx context.Context, tokenHash string, now time.Time) (*models.UserSession, error)

	// FindActiveSessionByID 按 session id 查一条**未撤销、未过期**的会话。
	//
	// task 202607120521 / 评审 R4：在此之前，撤销只写 user_sessions.revoked_at，而
	// JWT 路径**根本不查这张表**——撤销全部会话后旧 JWT 仍能通行 24 小时（已亲验）。
	// 这个方法是让 JWT 也接受同一个撤销权威的那把钥匙。
	FindActiveSessionByID(ctx context.Context, sessionID uuid.UUID, now time.Time) (*models.UserSession, error)

	TouchSession(ctx context.Context, sessionID uuid.UUID, now time.Time) error
	ListActiveSessions(ctx context.Context, userID uuid.UUID, now time.Time) ([]models.UserSession, error)
	RevokeSession(ctx context.Context, userID, sessionID uuid.UUID, now time.Time) error
	RevokeUserSessions(ctx context.Context, userID uuid.UUID, now time.Time) error
}
