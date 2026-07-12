package middleware

// JWT 撤销回归测试 —— task 202607120521 / 评审 R4。
//
// 评审 0712 的亲验实录：
//
//	登录 → 取 JWT + session_token
//	基线:   JWT 打 /me = 200,  session_token 打 /me = 200
//	DELETE /api/v1/auth/sessions（撤销该 user 全部 session）→ 204
//	撤销后: session_token 打 /me = 401   ← 撤销确实生效
//	撤销后: 同一 JWT     打 /me = 200   ← **JWT 完全绕过撤销**
//
// 「可撤销会话」这个承诺只对 session-token 客户端成立。被盗凭证、离职吊销、改密之后，
// 旧 JWT 仍有效 24 小时——过不了任何企业安全审计。
//
// 这组测试是那个洞的回归钉子：撤销之后，JWT 必须当场死。

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// signJWT 签一枚合法 JWT。sessionID 为 uuid.Nil 时模拟**存量旧 JWT**（无 session_id 声明）。
func signJWT(t *testing.T, userID, sessionID uuid.UUID) string {
	t.Helper()
	now := time.Now()
	claims := Claims{
		UserID:    userID,
		Email:     "victim@example.com",
		SessionID: sessionID,
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    "code-scalpel-test",
			Subject:   userID.String(),
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(24 * time.Hour)),
		},
	}
	signed, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(testJWTSecret))
	if err != nil {
		t.Fatalf("sign jwt: %v", err)
	}
	return signed
}

// revocableSessions 是一个内存 session 权威：可以撤销。
type revocableSessions struct {
	revoked map[uuid.UUID]bool
}

func (r *revocableSessions) validator() SessionIDValidator {
	return func(_ context.Context, sessionID uuid.UUID) bool {
		return !r.revoked[sessionID]
	}
}

func runWithAuth(t *testing.T, mw gin.HandlerFunc, bearer string) int {
	t.Helper()
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.GET("/me", mw, func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"ok": true})
	})

	req := httptest.NewRequest(http.MethodGet, "/me", nil)
	req.Header.Set("Authorization", "Bearer "+bearer)
	rec := httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	return rec.Code
}

// TestJWT_RevokedSession_Denied 是 R4 的核心回归：撤销之后，同一枚 JWT 必须 401。
// 这条测试在修复前会失败（旧代码返回 200）——那正是评审亲验到的现象。
func TestJWT_RevokedSession_Denied(t *testing.T) {
	userID, sessionID := uuid.New(), uuid.New()
	sessions := &revocableSessions{revoked: map[uuid.UUID]bool{}}
	mw := AuthWithSessionAndRevocation(testJWTConfig(testJWTSecret), nil, sessions.validator())
	token := signJWT(t, userID, sessionID)

	// 基线：session 活着，JWT 通行。
	if code := runWithAuth(t, mw, token); code != http.StatusOK {
		t.Fatalf("撤销前 JWT 应当通行；got %d", code)
	}

	// 撤销该 session（等价于 DELETE /api/v1/auth/sessions）。
	sessions.revoked[sessionID] = true

	// 撤销后：**同一枚 JWT 必须当场失效**。这就是 R4。
	if code := runWithAuth(t, mw, token); code != http.StatusUnauthorized {
		t.Fatalf("撤销 session 后，绑定它的 JWT 必须 401——否则「可撤销会话」是假的；got %d", code)
	}
}

// TestJWT_WithoutSessionClaim_Denied：存量旧 JWT 没有 session_id 声明。
//
// 一枚不与任何 session 绑定的凭证**本就无法被撤销**，不该继续被信任 → fail-closed 拒绝。
// 代价是本次部署让所有既有登录态失效、用户需重新登录；这是安全修复的必然代价，
// 也正是「撤销真的生效」的证明。
func TestJWT_WithoutSessionClaim_Denied(t *testing.T) {
	sessions := &revocableSessions{revoked: map[uuid.UUID]bool{}}
	mw := AuthWithSessionAndRevocation(testJWTConfig(testJWTSecret), nil, sessions.validator())

	legacyToken := signJWT(t, uuid.New(), uuid.Nil) // 无 session_id

	if code := runWithAuth(t, mw, legacyToken); code != http.StatusUnauthorized {
		t.Fatalf("无 session_id 的存量 JWT 必须 fail-closed 拒绝；got %d", code)
	}
}

// TestJWT_ActiveSession_Allowed 是零功能损失的证明：会话活着时，正常登录态必须照旧通行。
// 防的是「一刀切全拒」式的假修复。
func TestJWT_ActiveSession_Allowed(t *testing.T) {
	userID, sessionID := uuid.New(), uuid.New()
	sessions := &revocableSessions{revoked: map[uuid.UUID]bool{}}
	mw := AuthWithSessionAndRevocation(testJWTConfig(testJWTSecret), nil, sessions.validator())

	if code := runWithAuth(t, mw, signJWT(t, userID, sessionID)); code != http.StatusOK {
		t.Fatalf("活跃 session 的 JWT 必须通行；got %d", code)
	}
}

// TestJWT_ContextCarriesSessionID：修复前 JWT 路径把 session_id 写成 uuid.Nil，
// 下游因此无法做单会话级操作。修复后必须如实携带。
func TestJWT_ContextCarriesSessionID(t *testing.T) {
	userID, sessionID := uuid.New(), uuid.New()
	sessions := &revocableSessions{revoked: map[uuid.UUID]bool{}}
	mw := AuthWithSessionAndRevocation(testJWTConfig(testJWTSecret), nil, sessions.validator())

	gin.SetMode(gin.TestMode)
	engine := gin.New()
	var gotSession uuid.UUID
	engine.GET("/me", mw, func(c *gin.Context) {
		if v, ok := c.Get(ContextKeySessionID); ok {
			gotSession, _ = v.(uuid.UUID)
		}
		c.Status(http.StatusOK)
	})

	req := httptest.NewRequest(http.MethodGet, "/me", nil)
	req.Header.Set("Authorization", "Bearer "+signJWT(t, userID, sessionID))
	engine.ServeHTTP(httptest.NewRecorder(), req)

	if gotSession != sessionID {
		t.Fatalf("JWT 路径必须把真实 session_id 写进 context；want %s got %s", sessionID, gotSession)
	}
}

// TestJWT_RevocationDisabled_LegacyBehavior 固定回滚闸门的语义：
// validator 为 nil 时退回旧行为（JWT 不过撤销校验）。这是 P 级变更的逃生阀，
// 必须有测试钉住它确实还能用——但**生产必须注入**，见 router.go。
func TestJWT_RevocationDisabled_LegacyBehavior(t *testing.T) {
	mw := AuthWithSessionAndRevocation(testJWTConfig(testJWTSecret), nil, nil)

	if code := runWithAuth(t, mw, signJWT(t, uuid.New(), uuid.Nil)); code != http.StatusOK {
		t.Fatalf("回滚闸门（validator=nil）应退回旧行为放行；got %d", code)
	}
}
