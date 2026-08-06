package cody

import (
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

func TestCanStreamSessionScopesPublicAndAuthenticatedSessions(t *testing.T) {
	gin.SetMode(gin.TestMode)

	ownerID := uuid.New()
	otherID := uuid.New()

	w := httptest.NewRecorder()
	publicCtx, _ := gin.CreateTestContext(w)
	if !canStreamSession(publicCtx, agent.PublicCodyUserID()) {
		t.Fatal("public route should stream public Cody sessions")
	}
	if canStreamSession(publicCtx, ownerID) {
		t.Fatal("public route must not stream authenticated user sessions")
	}

	w = httptest.NewRecorder()
	authCtx, _ := gin.CreateTestContext(w)
	authCtx.Set(middleware.ContextKeyUserID, ownerID)
	if !canStreamSession(authCtx, ownerID) {
		t.Fatal("authenticated route should stream own session")
	}
	if canStreamSession(authCtx, otherID) {
		t.Fatal("authenticated route must not stream another user's session")
	}
}
