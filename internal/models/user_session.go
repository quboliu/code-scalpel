package models

import (
	"time"

	"github.com/google/uuid"
)

// UserSession is the revocable browser-session truth source. The raw session
// token is shown only once to the BFF; the database stores a hash.
type UserSession struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID    uuid.UUID `gorm:"type:uuid;not null;index" json:"user_id"`
	User      User      `gorm:"foreignKey:UserID" json:"-"`
	TokenHash string    `gorm:"not null;uniqueIndex;size:64" json:"-"`

	UserAgent string `gorm:"type:text" json:"user_agent"`
	IPAddress string `gorm:"size:64" json:"ip_address"`

	CreatedAt  time.Time  `json:"created_at"`
	LastSeenAt time.Time  `gorm:"index" json:"last_seen_at"`
	ExpiresAt  time.Time  `gorm:"not null;index" json:"expires_at"`
	RevokedAt  *time.Time `gorm:"index" json:"revoked_at,omitempty"`
}

func (UserSession) TableName() string {
	return "auth_sessions"
}
