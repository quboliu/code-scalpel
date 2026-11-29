package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

var (
	ErrUserNotFound       = errors.New("user not found")
	ErrEmailAlreadyExists = errors.New("email already exists")
	ErrInvalidCredentials = errors.New("invalid credentials")
	ErrInvalidSession     = errors.New("invalid session")
)

// Service handles authentication business logic.
type Service struct {
	repo           Repository
	jwtConfig      config.JWTConfig
	demoLoginName  string
	demoLoginEmail string
}

// NewService creates a new authentication service.
func NewService(repo Repository, jwtConfig config.JWTConfig) *Service {
	return &Service{
		repo:      repo,
		jwtConfig: jwtConfig,
	}
}

// WithDemoLogin enables the configured bootstrap account's optional sign-in name.
func (s *Service) WithDemoLogin(cfg config.DemoUserConfig) *Service {
	if cfg.Enabled {
		s.demoLoginName = strings.TrimSpace(cfg.LoginName)
		s.demoLoginEmail = strings.ToLower(strings.TrimSpace(cfg.Email))
	}
	return s
}

type SessionMetadata struct {
	UserAgent string
	IPAddress string
}

// Register creates a new user account.
func (s *Service) Register(req RegisterRequest, meta ...SessionMetadata) (*AuthResponse, error) {
	ctx := context.Background()

	// Check if email already exists
	if _, err := s.repo.FindUserByEmail(ctx, req.Email); err == nil {
		return nil, ErrEmailAlreadyExists
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	// Hash password
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	// Create user
	user := models.User{
		Email:        req.Email,
		PasswordHash: string(hashedPassword),
		DisplayName:  req.DisplayName,
	}

	if err := s.repo.CreateUser(ctx, &user); err != nil {
		return nil, err
	}

	return s.authResponse(ctx, user, firstSessionMetadata(meta))
}

// Login authenticates a user and returns a JWT token.
func (s *Service) Login(req LoginRequest, meta ...SessionMetadata) (*AuthResponse, error) {
	ctx := context.Background()

	email := req.Email
	if req.Username != "" {
		if email != "" || s.demoLoginEmail == "" || req.Username != s.demoLoginName {
			return nil, ErrInvalidCredentials
		}
		email = s.demoLoginEmail
	}
	user, err := s.repo.FindUserByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidCredentials
		}
		return nil, err
	}

	// 平台内置账号一律不可交互登录（评审 R2，task 202607120521）。
	//
	// 这是 R2 的第二道锁。第一道锁是 PasswordHash 置随机丢弃哨兵（见
	// agent.SystemAccountSentinelHash），理论上已经没人能通过 bcrypt 比对。这一道锁
	// 独立生效：即使将来有人（迁移写错、seed 脚本手滑、未来某个内置账号照搬旧套路）
	// 给 system 账号写了一个合法 hash，登录依然被拒。
	//
	// 返回 ErrInvalidCredentials 而非「此账号禁止登录」：不向攻击者确认该账号存在。
	if user.IsSystem {
		return nil, ErrInvalidCredentials
	}

	// Verify password
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		return nil, ErrInvalidCredentials
	}

	return s.authResponse(ctx, *user, firstSessionMetadata(meta))
}

// GetCurrentUser returns the current user by ID.
func (s *Service) GetCurrentUser(userID uuid.UUID) (*UserInfo, error) {
	ctx := context.Background()

	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrUserNotFound
		}
		return nil, err
	}

	return &UserInfo{
		ID:          user.ID.String(),
		Email:       user.Email,
		DisplayName: user.DisplayName,
	}, nil
}

func (s *Service) ListActiveSessions(userID uuid.UUID, currentSessionID *uuid.UUID) ([]SessionInfo, error) {
	ctx := context.Background()
	sessions, err := s.repo.ListActiveSessions(ctx, userID, time.Now())
	if err != nil {
		return nil, err
	}
	out := make([]SessionInfo, 0, len(sessions))
	for i := range sessions {
		session := sessions[i]
		out = append(out, sessionInfo(session, currentSessionID))
	}
	return out, nil
}

func (s *Service) RevokeSession(userID, sessionID uuid.UUID) error {
	return s.repo.RevokeSession(context.Background(), userID, sessionID, time.Now())
}

func (s *Service) RevokeUserSessions(userID uuid.UUID) error {
	return s.repo.RevokeUserSessions(context.Background(), userID, time.Now())
}

func (s *Service) RefreshSession(userID, sessionID uuid.UUID, meta SessionMetadata) (*AuthResponse, error) {
	ctx := context.Background()
	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrUserNotFound
		}
		return nil, err
	}
	if err := s.repo.RevokeSession(ctx, userID, sessionID, time.Now()); err != nil {
		return nil, err
	}
	return s.authResponse(ctx, *user, meta)
}

func (s *Service) ValidateSessionToken(ctx context.Context, token, userAgent, ipAddress string) (*middleware.SessionAuthResult, string) {
	token = strings.TrimSpace(token)
	if token == "" {
		return nil, "Invalid or expired session"
	}
	session, err := s.repo.FindActiveSessionByTokenHash(ctx, hashSessionToken(token), time.Now())
	if err != nil {
		return nil, "Invalid or expired session"
	}
	if err := s.repo.TouchSession(ctx, session.ID, time.Now()); err != nil {
		return nil, "Invalid or expired session"
	}
	return &middleware.SessionAuthResult{
		UserID:    session.UserID,
		Email:     session.User.Email,
		SessionID: session.ID,
	}, ""
}

func NewSessionValidator(repo Repository) middleware.BearerSessionValidator {
	service := NewService(repo, config.JWTConfig{})
	return service.ValidateSessionToken
}

func (s *Service) authResponse(ctx context.Context, user models.User, meta SessionMetadata) (*AuthResponse, error) {
	// 顺序很关键（task 202607120521 / R4）：**先建 session，再签 JWT**。
	//
	// 旧代码是反的——先签一枚与任何 session 都无关的无状态 JWT，再另建一个 session。
	// 于是产生了两套互不相认的凭证、两套撤销语义，JWT 那套根本无法撤销。
	// 现在 JWT 必须携带它所绑定的 session id，所以 session 必须先存在。
	sessionToken, session, err := s.createSession(ctx, user, meta)
	if err != nil {
		return nil, err
	}
	token, err := s.generateToken(user, session.ID)
	if err != nil {
		return nil, err
	}
	return &AuthResponse{
		Token:        token,
		SessionToken: sessionToken,
		User:         userInfo(user),
		Session:      ptr(sessionInfo(*session, &session.ID)),
	}, nil
}

// ValidateJWTSession 报告一枚 JWT 所绑定的 session 是否仍然有效（未撤销、未过期）。
// 这是 middleware.SessionIDValidator 的实现——JWT 路径的撤销校验入口。
func (s *Service) ValidateJWTSession(ctx context.Context, sessionID uuid.UUID) bool {
	if sessionID == uuid.Nil {
		return false
	}
	_, err := s.repo.FindActiveSessionByID(ctx, sessionID, time.Now())
	return err == nil
}

// NewJWTSessionValidator 装配 JWT 路径的撤销校验器，供 router 注入中间件。
func NewJWTSessionValidator(repo Repository) middleware.SessionIDValidator {
	service := NewService(repo, config.JWTConfig{})
	return service.ValidateJWTSession
}

func (s *Service) createSession(ctx context.Context, user models.User, meta SessionMetadata) (string, *models.UserSession, error) {
	token, err := newSessionToken()
	if err != nil {
		return "", nil, err
	}
	now := time.Now()
	session := &models.UserSession{
		UserID:     user.ID,
		TokenHash:  hashSessionToken(token),
		UserAgent:  meta.UserAgent,
		IPAddress:  meta.IPAddress,
		LastSeenAt: now,
		ExpiresAt:  now.Add(s.sessionDuration()),
	}
	if err := s.repo.CreateSession(ctx, session); err != nil {
		return "", nil, err
	}
	return token, session, nil
}

func (s *Service) sessionDuration() time.Duration {
	if s.jwtConfig.Expiration <= 0 {
		return 24 * time.Hour
	}
	return s.jwtConfig.Expiration
}

func firstSessionMetadata(values []SessionMetadata) SessionMetadata {
	if len(values) == 0 {
		return SessionMetadata{}
	}
	return values[0]
}

func userInfo(user models.User) UserInfo {
	return UserInfo{
		ID:          user.ID.String(),
		Email:       user.Email,
		DisplayName: user.DisplayName,
	}
}

func sessionInfo(session models.UserSession, currentSessionID *uuid.UUID) SessionInfo {
	info := SessionInfo{
		ID:         session.ID.String(),
		UserAgent:  session.UserAgent,
		IPAddress:  session.IPAddress,
		CreatedAt:  session.CreatedAt.UTC().Format(time.RFC3339),
		LastSeenAt: session.LastSeenAt.UTC().Format(time.RFC3339),
		ExpiresAt:  session.ExpiresAt.UTC().Format(time.RFC3339),
	}
	if currentSessionID != nil && *currentSessionID == session.ID {
		info.Current = true
	}
	if session.RevokedAt != nil {
		info.RevokedAt = session.RevokedAt.UTC().Format(time.RFC3339)
	}
	return info
}

func ptr[T any](value T) *T {
	return &value
}

func newSessionToken() (string, error) {
	var buf [32]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return "", fmt.Errorf("generate session token: %w", err)
	}
	return base64.RawURLEncoding.EncodeToString(buf[:]), nil
}

func hashSessionToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

// generateToken creates a new JWT token for a user, bound to sessionID.
//
// sessionID 不是可选的：一枚不绑定 session 的 JWT 无法被撤销（评审 R4）。中间件对
// 缺失 session_id 的 JWT 一律 401，所以这里必须传真值。
func (s *Service) generateToken(user models.User, sessionID uuid.UUID) (string, error) {
	now := time.Now()
	claims := middleware.Claims{
		UserID:    user.ID,
		Email:     user.Email,
		SessionID: sessionID,
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    s.jwtConfig.Issuer,
			Subject:   user.ID.String(),
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(s.jwtConfig.Expiration)),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(s.jwtConfig.Secret))
}
