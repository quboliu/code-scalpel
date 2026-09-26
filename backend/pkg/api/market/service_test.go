package market

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// ─── DB setup ────────────────────────────────────────────────────────────────

func newMarketTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}

	stmts := []string{
		`CREATE TABLE diagram_tags (
			diagram_id text not null,
			namespace text not null,
			tag text not null,
			weight real default 1.0,
			locked boolean default 0,
			primary key (diagram_id, namespace, tag)
		)`,
		`CREATE TABLE diagram_sets (
			id text primary key,
			name text not null,
			engine text not null,
			source text not null,
			description text,
			thumbnail text,
			thumbnail_status text not null,
			author text,
			source_kind text not null,
			visibility text not null default 'private',
			summary text,
			slug text,
			status text,
			owner_id text,
			category_id text,
			latest_version_no integer,
			published_version_id text,
			has_unpublished_changes boolean not null default 0,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE diagram_set_versions (
			id text primary key,
			diagram_set_id text not null,
			version_no integer not null,
			template_body text not null,
			ir text
		)`,
		`CREATE TABLE users (id text primary key, email text, deleted_at datetime)`,
		`CREATE TABLE documents (
			id text primary key,
			collection_id text not null,
			owner_id text,
			visibility text not null default 'private',
			parent_id text,
			created_by text not null,
			title text not null,
			tags text,
			content text,
			markdown text,
			framework text,
			attachments text,
			current_revision_id text,
			published_revision_id text,
			sort_order integer,
			word_count integer,
			is_archived boolean,
			is_pinned boolean,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE projects (
			id text primary key,
			owner_id text not null,
			name text not null,
			description text,
			visibility text not null default 'private',
			source_type text not null,
			source_url text,
			language text,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
		`CREATE TABLE skills (
			id text primary key,
			slug text not null unique,
			name text not null,
			description text,
			namespace text not null default 'code',
			category text not null default 'analysis',
			target_type text not null default 'codeset',
			execution_mode text not null default 'strategy',
			allowed_tools text not null default '[]',
			steps text not null default '[]',
			prompt text,
			config text not null default '{}',
			output_format text not null default 'markdown_report',
			diagram_set_id text,
			diagram_set_version_id text,
			model_provider text,
			model_name text,
			visibility text not null default 'public',
			owner_id text,
			forked_from_id text,
			project_id text,
			status text not null default 'active',
			icon text,
			color text,
			created_at datetime,
			updated_at datetime
		)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create schema: %v", err)
		}
	}
	return db
}

// ─── Seed helpers ─────────────────────────────────────────────────────────────

type marketFixtures struct {
	userAPublishedDiagram uuid.UUID
	userBPublishedDiagram uuid.UUID
	userADraftDiagram     uuid.UUID // 非 public，不应出现
	builtinDiagram        uuid.UUID // builtin，不应出现
	userAPublishedDoc     uuid.UUID
	userBPublishedDoc     uuid.UUID
	userADraftDoc         uuid.UUID // 草稿，不应出现
	userAPublicCodeset    uuid.UUID
	userBPublicCodeset    uuid.UUID
	userAPrivateCodeset   uuid.UUID // private，不应出现
	systemSkill           uuid.UUID
	publicSkill           uuid.UUID
	privateSkill          uuid.UUID // private，不应出现
	archivedSkill         uuid.UUID // archived，不应出现
	// 图范式（Slice 4）
}

func seedMarketAssets(t *testing.T, db *gorm.DB, userA, userB uuid.UUID) marketFixtures {
	t.Helper()
	base := time.Date(2026, 6, 1, 12, 0, 0, 0, time.UTC)
	f := marketFixtures{
		userAPublishedDiagram: uuid.New(),
		userBPublishedDiagram: uuid.New(),
		userADraftDiagram:     uuid.New(),
		builtinDiagram:        uuid.New(),
		userAPublishedDoc:     uuid.New(),
		userBPublishedDoc:     uuid.New(),
		userADraftDoc:         uuid.New(),
		userAPublicCodeset:    uuid.New(),
		userBPublicCodeset:    uuid.New(),
		userAPrivateCodeset:   uuid.New(),
		systemSkill:           uuid.New(),
		publicSkill:           uuid.New(),
		privateSkill:          uuid.New(),
		archivedSkill:         uuid.New(),
		// 图范式（Slice 4）
	}

	insertDiagram := func(id uuid.UUID, owner *uuid.UUID, sourceKind, name string, published bool) {
		var o any
		if owner != nil {
			o = owner.String()
		}
		visibility := "private"
		if sourceKind == "builtin" || published {
			visibility = "public"
		}
		var publishedVersionID any
		if published {
			versionID := uuid.New()
			publishedVersionID = versionID.String()
			if err := db.Exec("INSERT INTO diagram_set_versions (id, diagram_set_id, version_no, template_body) VALUES (?, ?, ?, ?)", versionID, id, 1, "published-v1").Error; err != nil {
				t.Fatalf("insert diagram version %s: %v", name, err)
			}
		}
		if err := db.Exec(
			`INSERT INTO diagram_sets (id,name,engine,source,description,thumbnail,thumbnail_status,author,source_kind,visibility,owner_id,latest_version_no,published_version_id,has_unpublished_changes,created_at,updated_at)
			 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			id.String(), name, "mermaid", "A-->B", "", "", "pending", "", sourceKind, visibility, o, 1, publishedVersionID, false,
			base, base.Add(time.Hour),
		).Error; err != nil {
			t.Fatalf("insert diagram %s: %v", name, err)
		}
	}

	insertDoc := func(id, ownerID, createdBy uuid.UUID, title string, published bool) {
		collID := uuid.New()
		visibility := "private"
		if published {
			visibility = "public"
		}
		if err := db.Exec(
			`INSERT INTO documents (id,collection_id,owner_id,visibility,created_by,title,tags,content,markdown,framework,attachments,published_revision_id,sort_order,word_count,is_archived,is_pinned,created_at,updated_at)
			 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			id.String(), collID.String(), ownerID.String(), visibility, createdBy.String(), title, "[]", "{}", "# "+title, "", "{}",
			func() any {
				if published {
					return uuid.New().String()
				}
				return nil
			}(),
			0, len(title), false, false, base, base.Add(time.Hour),
		).Error; err != nil {
			t.Fatalf("insert doc %s: %v", title, err)
		}
	}

	insertCodeset := func(id, ownerID uuid.UUID, name, visibility string) {
		if err := db.Exec(
			`INSERT INTO projects (id,owner_id,name,description,visibility,source_type,created_at,updated_at)
			 VALUES (?,?,?,?,?,?,?,?)`,
			id.String(), ownerID.String(), name, "", visibility, "zip_upload", base, base.Add(time.Hour),
		).Error; err != nil {
			t.Fatalf("insert codeset %s: %v", name, err)
		}
	}

	insertSkill := func(id uuid.UUID, slug, name, visibility, status string) {
		if err := db.Exec(
			`INSERT INTO skills (id,slug,name,visibility,status,namespace,category,target_type,execution_mode,allowed_tools,steps,config,output_format,created_at,updated_at)
			 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			id.String(), slug, name, visibility, status, "code", "analysis", "codeset", "strategy", "[]", "[]", "{}", "markdown_report",
			base, base.Add(time.Hour),
		).Error; err != nil {
			t.Fatalf("insert skill %s: %v", name, err)
		}
	}

	insertDiagram(f.userAPublishedDiagram, &userA, "user", "UserA Published Flow", true)
	insertDiagram(f.userBPublishedDiagram, &userB, "user", "UserB Published Flow", true)
	insertDiagram(f.userADraftDiagram, &userA, "user", "UserA Draft Flow", false)
	insertDiagram(f.builtinDiagram, nil, "builtin", "Builtin Template", false)

	insertDoc(f.userAPublishedDoc, userA, userB, "UserA Published Article", true)
	insertDoc(f.userBPublishedDoc, userB, userB, "UserB Published Article", true)
	insertDoc(f.userADraftDoc, userA, userA, "UserA Draft Article", false)

	insertCodeset(f.userAPublicCodeset, userA, "UserA Public Repo", "public")
	insertCodeset(f.userBPublicCodeset, userB, "UserB Public Repo", "public")
	insertCodeset(f.userAPrivateCodeset, userA, "UserA Private Repo", "private")

	insertSkill(f.systemSkill, "sys-skill", "System Skill", "public", "active")
	insertSkill(f.publicSkill, "pub-skill", "Public Skill", "public", "active")
	insertSkill(f.privateSkill, "priv-skill", "Private Skill", "private", "active")
	insertSkill(f.archivedSkill, "arch-skill", "Archived Skill", "public", "archived")

	// 图范式

	return f
}

// ─── Test helpers ─────────────────────────────────────────────────────────────

func marketTestAuth(userID uuid.UUID) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Set(middleware.ContextKeyUserID, userID)
		c.Next()
	}
}

func requestMarketAssets(t *testing.T, router http.Handler, target string) ListAssetsResponse {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, target, nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("%s status = %d, body = %s", target, rec.Code, rec.Body.String())
	}
	var resp ListAssetsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	return resp
}

func hasItem(resp ListAssetsResponse, id uuid.UUID) bool {
	for _, item := range resp.Items {
		if item.ID == id.String() {
			return true
		}
	}
	return false
}

func hasItemWithKind(resp ListAssetsResponse, id uuid.UUID, kind string) bool {
	for _, item := range resp.Items {
		if item.ID == id.String() && item.Kind == kind {
			return true
		}
	}
	return false
}

func findItemWithKind(resp ListAssetsResponse, id uuid.UUID, kind string) (AssetResponse, bool) {
	for _, item := range resp.Items {
		if item.ID == id.String() && item.Kind == kind {
			return item, true
		}
	}
	return AssetResponse{}, false
}

func assertAssetActions(t *testing.T, item AssetResponse, want ...AssetAction) {
	t.Helper()
	if len(item.Actions) != len(want) {
		t.Fatalf("%s/%s actions = %#v, want %#v", item.Kind, item.ID, item.Actions, want)
	}
	for i := range want {
		if item.Actions[i] != want[i] {
			t.Fatalf("%s/%s actions = %#v, want %#v", item.Kind, item.ID, item.Actions, want)
		}
	}
}

func assertAssetCapabilities(t *testing.T, item AssetResponse, want ...AssetCapability) {
	t.Helper()
	if len(item.Capabilities) != len(want) {
		t.Fatalf("%s/%s capabilities = %#v, want %#v", item.Kind, item.ID, item.Capabilities, want)
	}
	for i := range want {
		if item.Capabilities[i] != want[i] {
			t.Fatalf("%s/%s capabilities = %#v, want %#v", item.Kind, item.ID, item.Capabilities, want)
		}
	}
}

// ─── Tests ───────────────────────────────────────────────────────────────────

// TestMarketOnlyPublicAssets 验证：
//  1. 只回 public 资产；draft / private / archived 不出现；builtin 图与 system 图范式
//     作为平台持有的 public 资产应出现（ADR 0013 R2 / task 202606021500 / 202606021730）
//  2. 跨类型合并（diagram + doc + codeset + skill）
//  3. 全体用户（userA 能看到 userB 的 public 资产）
//  4. type 过滤
//  5. q 标题模糊搜索
//  6. 分页
func TestMarketOnlyPublicAssets(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newMarketTestDB(t)
	userA := uuid.New()
	userB := uuid.New()
	f := seedMarketAssets(t, db, userA, userB)

	svc := NewService(NewGormRepository(db))
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), marketTestAuth(userA))

	// ── 1. 全类型 all ─────────────────────────────────────────────────────────
	all := requestMarketAssets(t, router, "/api/v1/market/assets")
	// 期望：3 diagrams（2 published + 1 builtin，ADR 0013 R2 builtin 上架 Market，task 202606021500）
	// + 2 docs + 2 codesets + 2 skills (system + public)
	// （202607160307 收编：diagram_paradigm 类型已退役）= 9
	if all.Total != 9 {
		t.Fatalf("total = %d, want 9 public assets (3 diagram incl. builtin + 2 doc + 2 codeset + 2 skill)", all.Total)
	}

	// 公开资产应出现
	if !hasItemWithKind(all, f.userAPublishedDiagram, "diagram") {
		t.Errorf("userAPublishedDiagram missing")
	}
	if !hasItemWithKind(all, f.userBPublishedDiagram, "diagram") {
		t.Errorf("userBPublishedDiagram missing (cross-user check)")
	}
	if !hasItemWithKind(all, f.userAPublishedDoc, "doc") {
		t.Errorf("userAPublishedDoc missing")
	}
	if !hasItemWithKind(all, f.userBPublishedDoc, "doc") {
		t.Errorf("userBPublishedDoc missing")
	}
	if item, ok := findItemWithKind(all, f.userAPublishedDoc, "doc"); !ok {
		t.Errorf("userAPublishedDoc missing for owner_id assertion")
	} else if item.OwnerID != userA.String() {
		t.Errorf("doc owner_id = %q, want document owner_id %s (not created_by %s)", item.OwnerID, userA, userB)
	} else {
		assertAssetActions(t, item, AssetActionView, AssetActionFork)
		assertAssetCapabilities(t, item, AssetCapabilityVersioned, AssetCapabilityHasPublishedSnapshot)
	}
	if !hasItemWithKind(all, f.userAPublicCodeset, "codeset") {
		t.Errorf("userAPublicCodeset missing")
	} else if item, ok := findItemWithKind(all, f.userAPublicCodeset, "codeset"); ok {
		assertAssetActions(t, item, AssetActionView)
		assertAssetCapabilities(t, item)
	}
	if !hasItemWithKind(all, f.userBPublicCodeset, "codeset") {
		t.Errorf("userBPublicCodeset missing")
	}
	if !hasItemWithKind(all, f.systemSkill, "skill") {
		t.Errorf("systemSkill missing")
	}
	if !hasItemWithKind(all, f.publicSkill, "skill") {
		t.Errorf("publicSkill missing")
	}

	// builtin 图作为平台持有的 public 资产应出现（ADR 0013 R2，task 202606021500）
	if !hasItemWithKind(all, f.builtinDiagram, "diagram") {
		t.Errorf("builtin diagram missing from market (should appear per ADR 0013 R2)")
	}

	// 非公开资产不应出现
	if hasItem(all, f.userADraftDiagram) {
		t.Errorf("draft diagram leaked into market")
	}
	if hasItem(all, f.userADraftDoc) {
		t.Errorf("draft doc leaked into market")
	}
	if hasItem(all, f.userAPrivateCodeset) {
		t.Errorf("private codeset leaked into market")
	}
	if hasItem(all, f.privateSkill) {
		t.Errorf("private skill leaked into market")
	}
	if hasItem(all, f.archivedSkill) {
		t.Errorf("archived skill leaked into market")
	}
	// ── 2. type=diagram ──────────────────────────────────────────────────────
	diagrams := requestMarketAssets(t, router, "/api/v1/market/assets?type=diagram")
	if diagrams.Total != 3 {
		t.Fatalf("diagram total = %d, want 3 (2 published + 1 builtin)", diagrams.Total)
	}
	for _, item := range diagrams.Items {
		if item.Kind != "diagram" {
			t.Errorf("type=diagram returned kind %q", item.Kind)
		}
	}

	// ── 3. type=doc ──────────────────────────────────────────────────────────
	docs := requestMarketAssets(t, router, "/api/v1/market/assets?type=doc")
	if docs.Total != 2 {
		t.Fatalf("doc total = %d, want 2", docs.Total)
	}

	// ── 4. type=codeset ───────────────────────────────────────────────────────
	codesets := requestMarketAssets(t, router, "/api/v1/market/assets?type=codeset")
	if codesets.Total != 2 {
		t.Fatalf("codeset total = %d, want 2", codesets.Total)
	}

	// ── 5. type=skill ────────────────────────────────────────────────────────
	skills := requestMarketAssets(t, router, "/api/v1/market/assets?type=skill")
	if skills.Total != 2 {
		t.Fatalf("skill total = %d, want 2 (system+public)", skills.Total)
	}

	// ── 6. q 搜索（标题模糊）────────────────────────────────────────────────
	search := requestMarketAssets(t, router, "/api/v1/market/assets?q=UserB")
	// "UserB Published Flow" + "UserB Published Article" + "UserB Public Repo" = 3
	if search.Total != 3 {
		t.Fatalf("q=UserB total = %d, want 3 (diagram+doc+codeset)", search.Total)
	}

	// ── 7. 分页 ───────────────────────────────────────────────────────────────
	page1 := requestMarketAssets(t, router, "/api/v1/market/assets?page=1&page_size=3")
	if page1.Page != 1 || page1.PageSize != 3 || len(page1.Items) != 3 {
		t.Fatalf("page1 = %+v, want page=1 page_size=3 len=3", page1)
	}
	page2 := requestMarketAssets(t, router, "/api/v1/market/assets?page=2&page_size=3")
	if page2.Page != 2 || page2.Total != 9 || len(page2.Items) != 3 {
		t.Fatalf("page2 = %+v, want page=2 total=9 len=3", page2)
	}

	// ── 9. 无效 type 返回 400 ────
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/v1/market/assets?type=invalid_type", nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid type status = %d, want 400", rec.Code)
	}
}

func TestMarketPublicDiagramUsesPublishedSnapshot(t *testing.T) {
	db := newMarketTestDB(t)
	ownerID := uuid.New()
	diagramID := uuid.New()
	publishedID := uuid.New()
	if err := db.Exec("INSERT INTO diagram_sets (id, name, engine, source, thumbnail_status, source_kind, visibility, owner_id, latest_version_no, published_version_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", diagramID, "public diagram", "mermaid", "draft-v2-secret", "pending", "user", "public", ownerID, 2, publishedID).Error; err != nil {
		t.Fatalf("insert diagram: %v", err)
	}
	if err := db.Exec("INSERT INTO diagram_set_versions (id, diagram_set_id, version_no, template_body) VALUES (?, ?, ?, ?)", publishedID, diagramID, 1, "published-v1").Error; err != nil {
		t.Fatalf("insert published version: %v", err)
	}

	result, err := NewService(NewGormRepository(db)).ListAssets(ListAssetsFilter{Type: AssetTypeDiagram})
	if err != nil {
		t.Fatalf("ListAssets: %v", err)
	}
	if len(result.Items) != 1 || result.Items[0].Source != "published-v1" {
		t.Fatalf("market items = %#v, want only frozen published v1", result.Items)
	}
}

func TestMarketResponsesUseInjectedAssetRegistry(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newMarketTestDB(t)
	userA := uuid.New()
	userB := uuid.New()
	f := seedMarketAssets(t, db, userA, userB)

	registry := assets.NewRegistry(assets.Descriptor{
		Kind:         assets.KindDocument,
		Actions:      []assets.Action{assets.ActionView, assets.ActionReport},
		Capabilities: []assets.Capability{assets.CapabilityRunnable},
	})
	svc := NewServiceWithAssetRegistry(NewGormRepository(db), registry)
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), marketTestAuth(userA))

	docs := requestMarketAssets(t, router, "/api/v1/market/assets?type=doc")
	item, ok := findItemWithKind(docs, f.userAPublishedDoc, "doc")
	if !ok {
		t.Fatalf("published doc missing")
	}

	assertAssetActions(t, item, AssetActionView, AssetActionReport)
	assertAssetCapabilities(t, item, AssetCapabilityRunnable)
}

func TestMarketResponseEncodesEmptyCapabilitySlicesAsArrays(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newMarketTestDB(t)
	userA := uuid.New()
	userB := uuid.New()
	seedMarketAssets(t, db, userA, userB)

	svc := NewService(NewGormRepository(db))
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), marketTestAuth(userA))

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/v1/market/assets?type=skill&page_size=1", nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}

	var resp struct {
		Items []struct {
			Kind         string          `json:"kind"`
			Actions      json.RawMessage `json:"actions"`
			Capabilities json.RawMessage `json:"capabilities"`
		} `json:"items"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if len(resp.Items) != 1 {
		t.Fatalf("items len = %d, want 1", len(resp.Items))
	}
	if resp.Items[0].Kind != string(AssetTypeSkill) {
		t.Fatalf("kind = %q, want skill", resp.Items[0].Kind)
	}
	if string(resp.Items[0].Actions) != `["view"]` {
		t.Fatalf("actions JSON = %s, want [\"view\"]", string(resp.Items[0].Actions))
	}
	if string(resp.Items[0].Capabilities) != `[]` {
		t.Fatalf("capabilities JSON = %s, want []", string(resp.Items[0].Capabilities))
	}
}
