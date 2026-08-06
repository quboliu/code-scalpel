package middleware

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

const (
	testJWTSecret = "test-auth-middleware-secret"
	testEmail     = "user@example.com"
)

type authContextResponse struct {
	UserID       string `json:"user_id"`
	HasUserID    bool   `json:"has_user_id"`
	Email        string `json:"email"`
	HasEmail     bool   `json:"has_email"`
	SessionID    string `json:"session_id"`
	HasSessionID bool   `json:"has_session_id"`
}

func TestAuth(t *testing.T) {
	gin.SetMode(gin.TestMode)

	userID := uuid.New()
	token := mintToken(testJWTSecret, userID, testEmail, time.Hour, jwt.SigningMethodHS256)

	t.Run("valid HS256 injects user context", func(t *testing.T) {
		router := authTestRouter(Auth(testJWTConfig(testJWTSecret)))
		rec := performAuthRequest(router, "Bearer "+token)

		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want %d", rec.Code, http.StatusOK)
		}

		got := decodeAuthContextResponse(t, rec)
		if !got.HasUserID {
			t.Fatal("HasUserID = false, want true")
		}
		if got.UserID != userID.String() {
			t.Fatalf("UserID = %q, want %q", got.UserID, userID.String())
		}
		if !got.HasEmail {
			t.Fatal("HasEmail = false, want true")
		}
		if got.Email != testEmail {
			t.Fatalf("Email = %q, want %q", got.Email, testEmail)
		}
	})

	tests := []struct {
		name       string
		authHeader string
	}{
		{
			name:       "missing Authorization header",
			authHeader: "",
		},
		{
			name:       "wrong Authorization scheme",
			authHeader: "Token " + token,
		},
		{
			name:       "bare token without Bearer prefix",
			authHeader: token,
		},
		{
			name:       "expired token",
			authHeader: "Bearer " + mintToken(testJWTSecret, userID, testEmail, -time.Hour, jwt.SigningMethodHS256),
		},
		{
			name:       "wrong signing secret",
			authHeader: "Bearer " + mintToken("other-secret", userID, testEmail, time.Hour, jwt.SigningMethodHS256),
		},
		{
			name:       "none algorithm token is rejected",
			authHeader: "Bearer " + mintNoneAlgToken(t, userID, testEmail, time.Hour),
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			router := authTestRouter(Auth(testJWTConfig(testJWTSecret)))
			rec := performAuthRequest(router, tt.authHeader)

			if rec.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want %d", rec.Code, http.StatusUnauthorized)
			}
		})
	}
}

func TestOptionalAuth(t *testing.T) {
	gin.SetMode(gin.TestMode)

	userID := uuid.New()
	validToken := mintToken(testJWTSecret, userID, testEmail, time.Hour, jwt.SigningMethodHS256)

	tests := []struct {
		name          string
		authHeader    string
		wantStatus    int
		wantHasUserID bool
		wantUserID    string
		wantHasEmail  bool
		wantEmail     string
	}{
		{
			name:       "missing header allows anonymous request",
			wantStatus: http.StatusOK,
			wantUserID: uuid.Nil.String(),
		},
		{
			name:          "valid token injects user context",
			authHeader:    "Bearer " + validToken,
			wantStatus:    http.StatusOK,
			wantHasUserID: true,
			wantUserID:    userID.String(),
			wantHasEmail:  true,
			wantEmail:     testEmail,
		},
		{
			name:       "invalid token is rejected",
			authHeader: "Bearer " + mintToken("other-secret", userID, testEmail, time.Hour, jwt.SigningMethodHS256),
			wantStatus: http.StatusUnauthorized,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			router := authTestRouter(OptionalAuth(testJWTConfig(testJWTSecret)))
			rec := performAuthRequest(router, tt.authHeader)

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tt.wantStatus)
			}
			if tt.wantStatus != http.StatusOK {
				return
			}

			got := decodeAuthContextResponse(t, rec)
			if got.HasUserID != tt.wantHasUserID {
				t.Fatalf("HasUserID = %v, want %v", got.HasUserID, tt.wantHasUserID)
			}
			if got.UserID != tt.wantUserID {
				t.Fatalf("UserID = %q, want %q", got.UserID, tt.wantUserID)
			}
			if got.HasEmail != tt.wantHasEmail {
				t.Fatalf("HasEmail = %v, want %v", got.HasEmail, tt.wantHasEmail)
			}
			if got.Email != tt.wantEmail {
				t.Fatalf("Email = %q, want %q", got.Email, tt.wantEmail)
			}
		})
	}
}

func TestAuthWithSession(t *testing.T) {
	gin.SetMode(gin.TestMode)

	userID := uuid.New()
	sessionID := uuid.New()
	validator := func(ctx context.Context, token, userAgent, ipAddress string) (*SessionAuthResult, string) {
		if token != "session-token" {
			return nil, "Invalid or expired session"
		}
		return &SessionAuthResult{
			UserID:    userID,
			Email:     testEmail,
			SessionID: sessionID,
		}, ""
	}

	router := authTestRouter(AuthWithSession(testJWTConfig(testJWTSecret), validator))
	rec := performAuthRequest(router, "Bearer session-token")

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusOK)
	}
	got := decodeAuthContextResponse(t, rec)
	if got.UserID != userID.String() || !got.HasUserID {
		t.Fatalf("user context = %#v", got)
	}
	if got.Email != testEmail || !got.HasEmail {
		t.Fatalf("email context = %#v", got)
	}
	if got.SessionID != sessionID.String() || !got.HasSessionID {
		t.Fatalf("session context = %#v", got)
	}

	rec = performAuthRequest(router, "Bearer other-session-token")
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("invalid session status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}
}

func TestGetUserID(t *testing.T) {
	gin.SetMode(gin.TestMode)

	t.Run("set", func(t *testing.T) {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		userID := uuid.New()
		c.Set(ContextKeyUserID, userID)

		got, ok := GetUserID(c)
		if !ok {
			t.Fatal("ok = false, want true")
		}
		if got != userID {
			t.Fatalf("userID = %s, want %s", got, userID)
		}
	})

	t.Run("not set", func(t *testing.T) {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())

		got, ok := GetUserID(c)
		if ok {
			t.Fatal("ok = true, want false")
		}
		if got != uuid.Nil {
			t.Fatalf("userID = %s, want %s", got, uuid.Nil)
		}
	})
}

func TestGetEmail(t *testing.T) {
	gin.SetMode(gin.TestMode)

	t.Run("set", func(t *testing.T) {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Set(ContextKeyEmail, testEmail)

		got, ok := GetEmail(c)
		if !ok {
			t.Fatal("ok = false, want true")
		}
		if got != testEmail {
			t.Fatalf("email = %q, want %q", got, testEmail)
		}
	})

	t.Run("not set", func(t *testing.T) {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())

		got, ok := GetEmail(c)
		if ok {
			t.Fatal("ok = true, want false")
		}
		if got != "" {
			t.Fatalf("email = %q, want empty", got)
		}
	})
}

func mintToken(secret string, userID uuid.UUID, email string, exp time.Duration, method jwt.SigningMethod) string {
	claims := Claims{
		UserID: userID,
		Email:  email,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(exp)),
		},
	}
	token, err := jwt.NewWithClaims(method, claims).SignedString([]byte(secret))
	if err != nil {
		panic(err)
	}
	return token
}

func mintNoneAlgToken(t *testing.T, userID uuid.UUID, email string, exp time.Duration) string {
	t.Helper()

	claims := Claims{
		UserID: userID,
		Email:  email,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(exp)),
		},
	}
	token, err := jwt.NewWithClaims(jwt.SigningMethodNone, claims).SignedString(jwt.UnsafeAllowNoneSignatureType)
	if err != nil {
		t.Fatalf("sign none-alg token: %v", err)
	}
	return token
}

func authTestRouter(middleware gin.HandlerFunc) *gin.Engine {
	router := gin.New()
	router.GET("/x", middleware, func(c *gin.Context) {
		userID, hasUserID := GetUserID(c)
		email, hasEmail := GetEmail(c)
		sessionID, hasSessionID := GetSessionID(c)
		c.JSON(http.StatusOK, authContextResponse{
			UserID:       userID.String(),
			HasUserID:    hasUserID,
			Email:        email,
			HasEmail:     hasEmail,
			SessionID:    sessionID.String(),
			HasSessionID: hasSessionID,
		})
	})
	return router
}

func performAuthRequest(router *gin.Engine, authHeader string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/x", nil)
	if authHeader != "" {
		req.Header.Set("Authorization", authHeader)
	}
	router.ServeHTTP(rec, req)
	return rec
}

func decodeAuthContextResponse(t *testing.T, rec *httptest.ResponseRecorder) authContextResponse {
	t.Helper()

	var got authContextResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("response json error = %v", err)
	}
	return got
}

func testJWTConfig(secret string) config.JWTConfig {
	return config.JWTConfig{Secret: secret}
}
