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

	// SessionID 把这枚 JWT 绑定到 user_sessions 里的一行。
	//
	// task 202607120521 / 评审 R4（已亲验）：在此之前 JWT 是**完全无状态**的——
	// 撤销全部会话后，旧 JWT 仍能通行整整 24 小时。「可撤销会话」这个承诺只对
	// session-token 客户端成立，对 JWT 客户端形同虚设。被盗凭证、离职吊销、改密，
	// 统统拦不住。
	//
	// 根因不是「JWT 有效期太长」——把它压到 15 分钟只是把窗口改小，「立即撤销」这条
	// 审计控制项照样过不了，且属于纪律禁止的降级糊弄。根因是**两套凭证有两套撤销
	// 语义**。这个字段把它们合一：撤销权威从此只有一个，就是 user_sessions 表。
	SessionID uuid.UUID `json:"session_id,omitempty"`

	jwt.RegisteredClaims
}

type SessionAuthResult struct {
	UserID    uuid.UUID
	Email     string
	SessionID uuid.UUID
}

type BearerSessionValidator func(ctx context.Context, token, userAgent, ipAddress string) (*SessionAuthResult, string)

// SessionIDValidator 校验 JWT 里携带的 session id 当前是否仍然有效（未撤销、未过期）。
// 返回 false 即拒绝——JWT 从此不再能绕过撤销。
type SessionIDValidator func(ctx context.Context, sessionID uuid.UUID) bool

// Auth returns a middleware that validates JWT tokens.
func Auth(jwtConfig config.JWTConfig) gin.HandlerFunc {
	return AuthWithSession(jwtConfig, nil)
}

func AuthWithSession(jwtConfig config.JWTConfig, sessionValidator BearerSessionValidator) gin.HandlerFunc {
	return AuthWithSessionAndRevocation(jwtConfig, sessionValidator, nil)
}

// AuthWithSessionAndRevocation 是认证中间件的完整形态：JWT 与 session token 两条路径
// **都**接受同一个撤销权威。
//
// jwtSessions 为 nil 时退回旧行为（JWT 不过撤销校验）——这是 P 级变更的回滚闸门：
// 出事时在 router 里把它摘掉即可，无需回滚代码。**生产必须注入**，见 router.go。
func AuthWithSessionAndRevocation(
	jwtConfig config.JWTConfig,
	sessionValidator BearerSessionValidator,
	jwtSessions SessionIDValidator,
) gin.HandlerFunc {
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

		// —— R4 的核心：JWT 签名有效 **不等于** 这枚凭证还能用。
		//
		// 必须再问一句「它绑定的那个 session 还活着吗」。撤销 / 登出 / 改密之后，
		// 那一行的 revoked_at 已经写上，这里当场 401。
		if jwtSessions != nil {
			if claims.SessionID == uuid.Nil {
				// 存量的旧 JWT 没有 session_id 声明——**fail-closed 拒绝**。
				//
				// 代价：本次部署会让所有既有登录态失效，用户需重新登录。这是安全修复
				// 的必然代价，也**正是「撤销真的生效」的证明**：一枚不与任何会话绑定的
				// 凭证，本就无法被撤销，不该继续被信任。
				c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
					"error": "Session expired, please sign in again",
				})
				return
			}
			if !jwtSessions(c.Request.Context(), claims.SessionID) {
				c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
					"error": "Session has been revoked",
				})
				return
			}
		}

		// Store user info in context.
		// session id 如实写入（不再是 uuid.Nil）——下游据此可做单会话级操作。
		setAuthContext(c, claims.UserID, claims.Email, claims.SessionID)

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
