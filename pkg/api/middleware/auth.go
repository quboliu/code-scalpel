package middleware

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// ContextKey constants for storing values in gin.Context.
const (
	ContextKeyUserID    = "user_id"
	ContextKeyEmail     = "email"
	ContextKeySessionID = "session_id"
)

// Claims represents JWT claims.
type Claims struct {
	UserID uuid.UUID `json:"user_id"`
	Email  string    `json:"email"`
	jwt.RegisteredClaims
}

type SessionAuthResult struct {
	UserID    uuid.UUID
	Email     string
	SessionID uuid.UUID
}

type BearerSessionValidator func(ctx context.Context, token, userAgent, ipAddress string) (*SessionAuthResult, string)

// Auth returns a middleware that validates JWT tokens.
func Auth(jwtConfig config.JWTConfig) gin.HandlerFunc {
	return AuthWithSession(jwtConfig, nil)
}

func AuthWithSession(jwtConfig config.JWTConfig, sessionValidator BearerSessionValidator) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Authorization header is required",
			})
			return
		}

		claims, errMsg := parseBearerClaims(authHeader, jwtConfig)
		if errMsg != "" {
			if setSessionContext(c, authHeader, sessionValidator) {
				c.Next()
				return
			}
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": errMsg})
			return
		}

		// Store user info in context
		setAuthContext(c, claims.UserID, claims.Email, uuid.Nil)

		c.Next()
	}
}

// OptionalAuth validates a Bearer token when present, but allows requests
// without Authorization through as anonymous.
func OptionalAuth(jwtConfig config.JWTConfig) gin.HandlerFunc {
	return OptionalAuthWithSession(jwtConfig, nil)
}

func OptionalAuthWithSession(jwtConfig config.JWTConfig, sessionValidator BearerSessionValidator) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.Next()
			return
		}

		claims, errMsg := parseBearerClaims(authHeader, jwtConfig)
		if errMsg != "" {
			if setSessionContext(c, authHeader, sessionValidator) {
				c.Next()
				return
			}
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": errMsg})
			return
		}

		setAuthContext(c, claims.UserID, claims.Email, uuid.Nil)

		c.Next()
	}
}

func setSessionContext(c *gin.Context, authHeader string, validator BearerSessionValidator) bool {
	if validator == nil {
		return false
	}
	token, ok := extractBearerToken(authHeader)
	if !ok {
		return false
	}
	result, errMsg := validator(c.Request.Context(), token, c.Request.UserAgent(), c.ClientIP())
	if errMsg != "" || result == nil {
		return false
	}
	setAuthContext(c, result.UserID, result.Email, result.SessionID)
	return true
}

func setAuthContext(c *gin.Context, userID uuid.UUID, email string, sessionID uuid.UUID) {
	c.Set(ContextKeyUserID, userID)
	c.Set(ContextKeyEmail, email)
	if sessionID != uuid.Nil {
		c.Set(ContextKeySessionID, sessionID)
	}
}

func parseBearerClaims(authHeader string, jwtConfig config.JWTConfig) (*Claims, string) {
	bearerToken, ok := extractBearerToken(authHeader)
	if !ok {
		return nil, "Authorization header format must be 'Bearer <token>'"
	}

	token, err := jwt.ParseWithClaims(bearerToken, &Claims{}, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, errors.New("unexpected signing method")
		}
		return []byte(jwtConfig.Secret), nil
	})
	if err != nil {
		return nil, "Invalid or expired token"
	}

	claims, ok := token.Claims.(*Claims)
	if !ok || !token.Valid {
		return nil, "Invalid token claims"
	}

	return claims, ""
}

func extractBearerToken(authHeader string) (string, bool) {
	parts := strings.SplitN(strings.TrimSpace(authHeader), " ", 2)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "bearer") {
		return "", false
	}
	token := strings.TrimSpace(parts[1])
	return token, token != ""
}

// GetUserID extracts the user ID from the gin context.
func GetUserID(c *gin.Context) (uuid.UUID, bool) {
	val, exists := c.Get(ContextKeyUserID)
	if !exists {
		return uuid.Nil, false
	}
	userID, ok := val.(uuid.UUID)
	return userID, ok
}

// GetEmail extracts the email from the gin context.
func GetEmail(c *gin.Context) (string, bool) {
	val, exists := c.Get(ContextKeyEmail)
	if !exists {
		return "", false
	}
	email, ok := val.(string)
	return email, ok
}

func GetSessionID(c *gin.Context) (uuid.UUID, bool) {
	val, exists := c.Get(ContextKeySessionID)
	if !exists {
		return uuid.Nil, false
	}
	sessionID, ok := val.(uuid.UUID)
	return sessionID, ok
}
