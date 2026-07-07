package auth

import (
	"context"
	"testing"
	"time"

	"github.com/gin-gonic/gin/binding"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// ---------- mock Repository ----------

// mockAuthRepo is an in-memory stand-in for the GORM-backed Repository.
// It stores independent copies of the users it holds so mutations made by
// callers after FindUserBy* / CreateUser returns can never leak back into
// the mock's internal state (mirrors the isolation a real DB round-trip
// would give you).
type mockAuthRepo struct {
	byEmail map[string]*models.User
	byID    map[uuid.UUID]*models.User
}

func newMockAuthRepo() *mockAuthRepo {
	return &mockAuthRepo{
		byEmail: make(map[string]*models.User),
		byID:    make(map[uuid.UUID]*models.User),
	}
}

func (m *mockAuthRepo) FindUserByEmail(ctx context.Context, email string) (*models.User, error) {
	u, ok := m.byEmail[email]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	cp := *u
	return &cp, nil
}

func (m *mockAuthRepo) CreateUser(ctx context.Context, user *models.User) error {
	// Mimic GORM populating generated fields on the caller's struct.
	if user.ID == uuid.Nil {
		user.ID = uuid.New()
	}
	now := time.Now()
	user.CreatedAt = now
	user.UpdatedAt = now

	stored := *user
	m.byEmail[user.Email] = &stored
	m.byID[user.ID] = &stored
	return nil
}

func (m *mockAuthRepo) FindUserByID(ctx context.Context, id uuid.UUID) (*models.User, error) {
	u, ok := m.byID[id]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	cp := *u
	return &cp, nil
}

var _ Repository = (*mockAuthRepo)(nil)

// ---------- test fixtures ----------

func testJWTConfig() config.JWTConfig {
	return config.JWTConfig{
		Secret:     "test-secret-key-not-for-production-use",
		Expiration: time.Hour,
		Issuer:     "code-scalpel-test",
	}
}

func newTestService() (*Service, *mockAuthRepo) {
	repo := newMockAuthRepo()
	return NewService(repo, testJWTConfig()), repo
}

// parseTestToken decodes a token issued by Service.generateToken and
// asserts it is signed by the same secret / algorithm the service uses.
func parseTestToken(t *testing.T, jwtCfg config.JWTConfig, tokenStr string) *middleware.Claims {
	t.Helper()
	claims := &middleware.Claims{}
	token, err := jwt.ParseWithClaims(tokenStr, claims, func(tok *jwt.Token) (interface{}, error) {
		return []byte(jwtCfg.Secret), nil
	})
	require.NoError(t, err)
	require.True(t, token.Valid)
	return claims
}

// ---------- Register ----------

func TestRegister_Success(t *testing.T) {
	svc, repo := newTestService()

	req := RegisterRequest{
		Email:       "alice@example.com",
		Password:    "supersecret123",
		DisplayName: "Alice",
	}

	resp, err := svc.Register(req)
	require.NoError(t, err)
	require.NotNil(t, resp)

	assert.NotEmpty(t, resp.Token)
	assert.Equal(t, req.Email, resp.User.Email)
	assert.Equal(t, req.DisplayName, resp.User.DisplayName)

	userID, err := uuid.Parse(resp.User.ID)
	require.NoError(t, err)

	// The token must be a genuine JWT for the newly created user.
	claims := parseTestToken(t, testJWTConfig(), resp.Token)
	assert.Equal(t, userID, claims.UserID)
	assert.Equal(t, req.Email, claims.Email)
	assert.Equal(t, "code-scalpel-test", claims.Issuer)

	// The user must actually be persisted via the repository, with the
	// password hashed (never stored/returned in plaintext).
	stored, ok := repo.byEmail[req.Email]
	require.True(t, ok, "user should be persisted in repo")
	assert.NotEqual(t, req.Password, stored.PasswordHash)
	assert.NoError(t, bcrypt.CompareHashAndPassword([]byte(stored.PasswordHash), []byte(req.Password)))
}

func TestRegister_DuplicateEmail(t *testing.T) {
	svc, _ := newTestService()

	req := RegisterRequest{
		Email:       "bob@example.com",
		Password:    "firstpassword1",
		DisplayName: "Bob",
	}
	_, err := svc.Register(req)
	require.NoError(t, err)

	dup := RegisterRequest{
		Email:       "bob@example.com",
		Password:    "secondpassword2",
		DisplayName: "Bob Again",
	}
	resp, err := svc.Register(dup)
	assert.Nil(t, resp)
	assert.ErrorIs(t, err, ErrEmailAlreadyExists)
}

// TestRegister_InvalidInput asserts the RegisterRequest binding tags reject
// empty/malformed email, empty/too-short password and empty display name.
// Service.Register itself performs no field-level validation — that is the
// handler's job via c.ShouldBindJSON, which runs the same validator this
// test exercises directly (see pkg/api/project/dto_test.go for the
// established pattern in this codebase).
func TestRegister_InvalidInput(t *testing.T) {
	valid := RegisterRequest{
		Email:       "carol@example.com",
		Password:    "longenoughpassword",
		DisplayName: "Carol",
	}
	require.NoError(t, binding.Validator.ValidateStruct(&valid), "sanity: valid request should pass validation")

	cases := []struct {
		name string
		req  RegisterRequest
	}{
		{
			name: "empty email",
			req:  RegisterRequest{Email: "", Password: valid.Password, DisplayName: valid.DisplayName},
		},
		{
			name: "malformed email",
			req:  RegisterRequest{Email: "not-an-email", Password: valid.Password, DisplayName: valid.DisplayName},
		},
		{
			name: "empty password",
			req:  RegisterRequest{Email: valid.Email, Password: "", DisplayName: valid.DisplayName},
		},
		{
			name: "too short password",
			req:  RegisterRequest{Email: valid.Email, Password: "short1", DisplayName: valid.DisplayName},
		},
		{
			name: "empty display name",
			req:  RegisterRequest{Email: valid.Email, Password: valid.Password, DisplayName: ""},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := binding.Validator.ValidateStruct(&tc.req)
			assert.Error(t, err, "expected validation error")
		})
	}
}

// ---------- Login ----------

func registerTestUser(t *testing.T, svc *Service, email, password, displayName string) *AuthResponse {
	t.Helper()
	resp, err := svc.Register(RegisterRequest{Email: email, Password: password, DisplayName: displayName})
	require.NoError(t, err)
	return resp
}

func TestLogin_Success(t *testing.T) {
	svc, _ := newTestService()
	registerTestUser(t, svc, "dave@example.com", "correcthorsebattery", "Dave")

	resp, err := svc.Login(LoginRequest{Email: "dave@example.com", Password: "correcthorsebattery"})
	require.NoError(t, err)
	require.NotNil(t, resp)

	assert.NotEmpty(t, resp.Token)
	assert.Equal(t, "dave@example.com", resp.User.Email)
	assert.Equal(t, "Dave", resp.User.DisplayName)

	claims := parseTestToken(t, testJWTConfig(), resp.Token)
	assert.Equal(t, "dave@example.com", claims.Email)
}

func TestLogin_WrongPassword(t *testing.T) {
	svc, _ := newTestService()
	registerTestUser(t, svc, "erin@example.com", "correctpassword1", "Erin")

	resp, err := svc.Login(LoginRequest{Email: "erin@example.com", Password: "wrongpassword1"})
	assert.Nil(t, resp)
	assert.ErrorIs(t, err, ErrInvalidCredentials)
}

func TestLogin_UserNotFound(t *testing.T) {
	svc, _ := newTestService()

	resp, err := svc.Login(LoginRequest{Email: "ghost@example.com", Password: "whatever123"})
	assert.Nil(t, resp)
	// Login intentionally maps "no such user" to the same generic
	// ErrInvalidCredentials as a wrong password, to avoid leaking whether
	// an email is registered.
	assert.ErrorIs(t, err, ErrInvalidCredentials)
}

// ---------- GetCurrentUser ----------

func TestGetCurrentUser_Success(t *testing.T) {
	svc, _ := newTestService()
	registered := registerTestUser(t, svc, "frank@example.com", "somepassword1", "Frank")

	userID, err := uuid.Parse(registered.User.ID)
	require.NoError(t, err)

	info, err := svc.GetCurrentUser(userID)
	require.NoError(t, err)
	require.NotNil(t, info)
	assert.Equal(t, registered.User.ID, info.ID)
	assert.Equal(t, "frank@example.com", info.Email)
	assert.Equal(t, "Frank", info.DisplayName)
}

func TestGetCurrentUser_NotFound(t *testing.T) {
	svc, _ := newTestService()

	info, err := svc.GetCurrentUser(uuid.New())
	assert.Nil(t, info)
	assert.ErrorIs(t, err, ErrUserNotFound)
}
