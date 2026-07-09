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
	repo      Repository
	jwtConfig config.JWTConfig
}

// NewService creates a new authentication service.
func NewService(repo Repository, jwtConfig config.JWTConfig) *Service {
	return &Service{
		repo:      repo,
		jwtConfig: jwtConfig,
	}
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

	user, err := s.repo.FindUserByEmail(ctx, req.Email)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidCredentials
		}
		return nil, err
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
	token, err := s.generateToken(user)
	if err != nil {
		return nil, err
	}
	sessionToken, session, err := s.createSession(ctx, user, meta)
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

// generateToken creates a new JWT token for a user.
func (s *Service) generateToken(user models.User) (string, error) {
	now := time.Now()
	claims := middleware.Claims{
		UserID: user.ID,
		Email:  user.Email,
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
