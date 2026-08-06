package drawchat

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

// newConvTestDB 建内存 sqlite + 统一会话两表（镜像 pkg/agent 的测试脚手架：
// 模型带 PG 专属 default 与 User FK，不能 AutoMigrate，走 raw DDL + UUID 回调）。
func newConvTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		DisableForeignKeyConstraintWhenMigrating: true,
	})
	if err != nil {
		t.Fatalf("open test db: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get sql db: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)

	db.Callback().Create().Before("gorm:create").Register("generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})

	for _, ddl := range []string{
		`CREATE TABLE IF NOT EXISTS conversations (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			surface TEXT NOT NULL DEFAULT '',
			entity_id TEXT,
			title TEXT DEFAULT '',
			leaf_id TEXT,
			last_message_at DATETIME,
			created_at DATETIME,
			updated_at DATETIME
		)`,
		`CREATE TABLE IF NOT EXISTS conversation_messages (
			id TEXT PRIMARY KEY,
			conversation_id TEXT NOT NULL,
			parent_id TEXT,
			role TEXT NOT NULL DEFAULT '',
			content BLOB,
			is_sidechain INTEGER NOT NULL DEFAULT 0,
			agent_id TEXT DEFAULT '',
			created_at DATETIME
		)`,
	} {
		if err := db.Exec(ddl).Error; err != nil {
			t.Fatalf("create table: %v", err)
		}
	}
	return db
}

// newConvTestRouter 装配带假鉴权（注入固定 userID）的 gin 路由。
func newConvTestRouter(store *agent.ConversationStore, userID *uuid.UUID) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	auth := func(c *gin.Context) {
		if userID != nil {
			c.Set(middleware.ContextKeyUserID, *userID)
		}
		c.Next()
	}
	NewConversationsHandler(store).RegisterRoutes(r.Group("/api/v1"), auth)
	return r
}

func doReq(t *testing.T, r *gin.Engine, method, path string) *httptest.ResponseRecorder {
	t.Helper()
	w := httptest.NewRecorder()
	req := httptest.NewRequest(method, path, nil)
	r.ServeHTTP(w, req)
	return w
}

func TestConversationsList_AuthAndFilter(t *testing.T) {
	db := newConvTestDB(t)
	store := agent.NewConversationStore(db)
	userA := uuid.New()
	entity1 := uuid.New()
	entity2 := uuid.New()

	convE1 := uuid.New()
	if _, err := store.GetOrCreateConversationByID(convE1, "draw", &entity1, userA); err != nil {
		t.Fatal(err)
	}
	convE2 := uuid.New()
	if _, err := store.GetOrCreateConversationByID(convE2, "draw", &entity2, userA); err != nil {
		t.Fatal(err)
	}
	codyConv := uuid.New()
	if _, err := store.GetOrCreateConversationByID(codyConv, "cody", nil, userA); err != nil {
		t.Fatal(err)
	}

	// 未鉴权 → 401
	if w := doReq(t, newConvTestRouter(store, nil), http.MethodGet, "/api/v1/draw-agent/conversations"); w.Code != http.StatusUnauthorized {
		t.Fatalf("未鉴权应 401，实际 %d", w.Code)
	}

	r := newConvTestRouter(store, &userA)

	// 非法 diagram_set_id → 400
	if w := doReq(t, r, http.MethodGet, "/api/v1/draw-agent/conversations?diagram_set_id=not-a-uuid"); w.Code != http.StatusBadRequest {
		t.Fatalf("非法 entity 应 400，实际 %d", w.Code)
	}
	// 非法 limit → 400
	if w := doReq(t, r, http.MethodGet, "/api/v1/draw-agent/conversations?limit=0"); w.Code != http.StatusBadRequest {
		t.Fatalf("非法 limit 应 400，实际 %d", w.Code)
	}

	// 全量：只见 draw 面 2 条（cody 不串面）
	w := doReq(t, r, http.MethodGet, "/api/v1/draw-agent/conversations")
	if w.Code != http.StatusOK {
		t.Fatalf("list 应 200，实际 %d body=%s", w.Code, w.Body.String())
	}
	var listResp struct {
		Conversations []struct {
			ID uuid.UUID `json:"id"`
		} `json:"conversations"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &listResp); err != nil {
		t.Fatalf("解析响应: %v", err)
	}
	if len(listResp.Conversations) != 2 {
		t.Fatalf("draw 全量应 2 条，实际 %d", len(listResp.Conversations))
	}

	// entity 过滤：只剩 entity1 的那条
	w = doReq(t, r, http.MethodGet, "/api/v1/draw-agent/conversations?diagram_set_id="+entity1.String())
	if err := json.Unmarshal(w.Body.Bytes(), &listResp); err != nil {
		t.Fatalf("解析响应: %v", err)
	}
	if len(listResp.Conversations) != 1 || listResp.Conversations[0].ID != convE1 {
		t.Fatalf("entity 过滤应只剩 %s，实际 %+v", convE1, listResp.Conversations)
	}
}

func TestConversationsGet_ReplayAndOwnership(t *testing.T) {
	db := newConvTestDB(t)
	store := agent.NewConversationStore(db)
	owner := uuid.New()
	stranger := uuid.New()
	entity := uuid.New()

	convID := uuid.New()
	if _, err := store.GetOrCreateConversationByID(convID, "draw", &entity, owner); err != nil {
		t.Fatal(err)
	}
	// 两条消息：user 文本 + assistant 带 tool_use 块
	if _, err := store.AppendMessage(convID, agent.RoleUser,
		[]agent.ContentBlock{{Type: "text", Text: "画一张架构图"}}, nil, false, ""); err != nil {
		t.Fatal(err)
	}
	if _, err := store.AppendMessage(convID, agent.RoleAssistant,
		[]agent.ContentBlock{{Type: "text", Text: "已生成"}}, nil, false, ""); err != nil {
		t.Fatal(err)
	}

	ownerRouter := newConvTestRouter(store, &owner)

	// 非法 id → 400
	if w := doReq(t, ownerRouter, http.MethodGet, "/api/v1/draw-agent/conversations/not-a-uuid"); w.Code != http.StatusBadRequest {
		t.Fatalf("非法 id 应 400，实际 %d", w.Code)
	}
	// 非 owner → 404
	if w := doReq(t, newConvTestRouter(store, &stranger), http.MethodGet, "/api/v1/draw-agent/conversations/"+convID.String()); w.Code != http.StatusNotFound {
		t.Fatalf("非 owner 应 404，实际 %d", w.Code)
	}

	// happy path：会话头 + 两条消息按时间序，content 是合法 JSON 块数组
	w := doReq(t, ownerRouter, http.MethodGet, "/api/v1/draw-agent/conversations/"+convID.String())
	if w.Code != http.StatusOK {
		t.Fatalf("get 应 200，实际 %d body=%s", w.Code, w.Body.String())
	}
	var getResp struct {
		Conversation struct {
			ID uuid.UUID `json:"id"`
		} `json:"conversation"`
		Messages []struct {
			Role    string          `json:"role"`
			Content json.RawMessage `json:"content"`
		} `json:"messages"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &getResp); err != nil {
		t.Fatalf("解析响应: %v", err)
	}
	if getResp.Conversation.ID != convID {
		t.Fatalf("会话头 id 不符：%s", getResp.Conversation.ID)
	}
	if len(getResp.Messages) != 2 || getResp.Messages[0].Role != "user" || getResp.Messages[1].Role != "assistant" {
		t.Fatalf("消息回放应 2 条且时间序，实际 %+v", getResp.Messages)
	}
	var blocks []agent.ContentBlock
	if err := json.Unmarshal(getResp.Messages[0].Content, &blocks); err != nil || len(blocks) != 1 || blocks[0].Text != "画一张架构图" {
		t.Fatalf("content 应为 ContentBlock 数组原样透传，实际 %s (err=%v)", getResp.Messages[0].Content, err)
	}

	// 非 draw 面的会话经本端点访问 → 404（不串 surface）
	codyConv := uuid.New()
	if _, err := store.GetOrCreateConversationByID(codyConv, "cody", nil, owner); err != nil {
		t.Fatal(err)
	}
	if w := doReq(t, ownerRouter, http.MethodGet, "/api/v1/draw-agent/conversations/"+codyConv.String()); w.Code != http.StatusNotFound {
		t.Fatalf("cody 会话经 draw 端点应 404，实际 %d", w.Code)
	}
}

func TestConversationsGet_ProjectsLatestResolvedReferencesAndHidesMarker(t *testing.T) {
	db := newConvTestDB(t)
	store := agent.NewConversationStore(db)
	owner := uuid.New()
	convID := uuid.New()
	if _, err := store.GetOrCreateConversationByID(convID, "draw", nil, owner); err != nil {
		t.Fatal(err)
	}
	paradigmID := uuid.New()
	references := []paradigmreference.ResolvedReference{{
		ParadigmID:      paradigmID,
		Title:           "对话章法",
		Origin:          models.ParadigmOriginUser,
		LatestVersionNo: 5,
	}}
	marked := appendResolvedReferenceMarker("画一张架构图", references)
	if _, err := store.AppendMessage(convID, agent.RoleUser,
		[]agent.ContentBlock{{Type: "text", Text: marked}}, nil, false, ""); err != nil {
		t.Fatal(err)
	}

	w := doReq(t, newConvTestRouter(store, &owner), http.MethodGet, "/api/v1/draw-agent/conversations/"+convID.String())
	if w.Code != http.StatusOK {
		t.Fatalf("get = %d body=%s", w.Code, w.Body.String())
	}
	var response struct {
		ResolvedReferences []paradigmreference.ResolvedReference `json:"resolved_references"`
		Messages           []struct {
			Content json.RawMessage `json:"content"`
		} `json:"messages"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if !reflect.DeepEqual(response.ResolvedReferences, references) {
		t.Fatalf("resolved references = %+v, want %+v", response.ResolvedReferences, references)
	}
	var blocks []agent.ContentBlock
	if err := json.Unmarshal(response.Messages[0].Content, &blocks); err != nil || len(blocks) != 1 {
		t.Fatalf("content = %s err=%v", response.Messages[0].Content, err)
	}
	if blocks[0].Text != "画一张架构图" || strings.Contains(blocks[0].Text, resolvedReferenceMarkerPrefix) {
		t.Fatalf("marker leaked in replay: %q", blocks[0].Text)
	}

	if _, err := store.AppendMessage(convID, agent.RoleUser,
		[]agent.ContentBlock{{Type: "text", Text: "下一轮不带参照"}}, nil, false, ""); err != nil {
		t.Fatal(err)
	}
	w = doReq(t, newConvTestRouter(store, &owner), http.MethodGet, "/api/v1/draw-agent/conversations/"+convID.String())
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode latest turn: %v", err)
	}
	if response.ResolvedReferences == nil || len(response.ResolvedReferences) != 0 {
		t.Fatalf("latest unreferenced turn should clear projection: %#v", response.ResolvedReferences)
	}
}

func TestConversationsDelete_OwnershipAndCascade(t *testing.T) {
	db := newConvTestDB(t)
	store := agent.NewConversationStore(db)
	owner := uuid.New()
	stranger := uuid.New()
	entity := uuid.New()

	convID := uuid.New()
	if _, err := store.GetOrCreateConversationByID(convID, "draw", &entity, owner); err != nil {
		t.Fatal(err)
	}

	// 非 owner 删 → 404，且会话仍在
	if w := doReq(t, newConvTestRouter(store, &stranger), http.MethodDelete, "/api/v1/draw-agent/conversations/"+convID.String()); w.Code != http.StatusNotFound {
		t.Fatalf("非 owner 删应 404，实际 %d", w.Code)
	}
	if _, err := store.GetOwnedConversation(convID, owner); err != nil {
		t.Fatalf("非 owner 删除后会话不应消失: %v", err)
	}

	// owner 删 → 200；再删 → 404
	ownerRouter := newConvTestRouter(store, &owner)
	if w := doReq(t, ownerRouter, http.MethodDelete, "/api/v1/draw-agent/conversations/"+convID.String()); w.Code != http.StatusOK {
		t.Fatalf("owner 删应 200，实际 %d", w.Code)
	}
	if w := doReq(t, ownerRouter, http.MethodDelete, "/api/v1/draw-agent/conversations/"+convID.String()); w.Code != http.StatusNotFound {
		t.Fatalf("重复删应 404，实际 %d", w.Code)
	}
}
