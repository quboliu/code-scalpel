package paradigmreference

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestResolveDirectParadigmUsesLatestFrozenVersionNumber(t *testing.T) {
	db := setupResolverDB(t)
	ownerID := uuid.New()
	draftID := seedParadigm(t, db, ownerID, "草稿范式", "当前草稿", models.ParadigmOriginUser)
	frozenID := seedParadigm(t, db, ownerID, "冻结范式", "与冻结正文不同的当前草稿", models.ParadigmOriginSystem)
	seedVersion(t, db, frozenID, 2, "旧正文")
	seedVersion(t, db, frozenID, 7, "也与当前正文不同")

	got, err := NewResolver(db).Resolve(context.Background(), ownerID, []Reference{
		{Kind: ReferenceKindParadigm, ID: draftID.String()},
		{Kind: ReferenceKindParadigm, ID: frozenID.String()},
	})
	if err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if len(got.ResolvedReferences) != 2 {
		t.Fatalf("resolved len = %d, want 2", len(got.ResolvedReferences))
	}
	if got.ResolvedReferences[0].LatestVersionNo != 0 {
		t.Fatalf("draft latest_version_no = %d, want 0", got.ResolvedReferences[0].LatestVersionNo)
	}
	if got.ResolvedReferences[1].LatestVersionNo != 7 {
		t.Fatalf("frozen latest_version_no = %d, want 7", got.ResolvedReferences[1].LatestVersionNo)
	}
	if got.ResolvedReferences[0].ViaAsset != nil || got.ResolvedReferences[1].ViaAsset != nil {
		t.Fatalf("direct paradigm must not carry via_asset: %+v", got.ResolvedReferences)
	}
	if !strings.Contains(got.PromptSection, "参照章法") ||
		!strings.Contains(got.PromptSection, "指导性而非强制") ||
		!strings.Contains(got.PromptSection, "当前草稿") {
		t.Fatalf("prompt section missing guidance/body: %q", got.PromptSection)
	}
}

func TestResolveAssetRequiresExplicitKindAndNeverProbesOtherTables(t *testing.T) {
	db := setupResolverDB(t)
	ownerID := uuid.New()
	sharedID := uuid.New()
	seedOwnedAsset(t, db, models.ParadigmAssetKindDocument, sharedID, ownerID)

	resolver := NewResolver(db)
	for name, ref := range map[string]Reference{
		"missing": {Kind: ReferenceKindAsset, ID: sharedID.String()},
		"invalid": {Kind: ReferenceKindAsset, AssetKind: "table", ID: sharedID.String()},
	} {
		t.Run(name, func(t *testing.T) {
			_, err := resolver.Resolve(context.Background(), ownerID, []Reference{ref})
			if !errors.Is(err, ErrInvalidReference) {
				t.Fatalf("err = %v, want ErrInvalidReference", err)
			}
		})
	}

	_, err := resolver.Resolve(context.Background(), ownerID, []Reference{{
		Kind: ReferenceKindAsset, AssetKind: models.ParadigmAssetKindCodeset, ID: sharedID.String(),
	}})
	if !errors.Is(err, ErrReferenceNotFound) {
		t.Fatalf("explicit codeset lookup err = %v, want ErrReferenceNotFound", err)
	}
}

func TestResolveAssetReturnsEveryLinkedOwnedParadigmWithViaAsset(t *testing.T) {
	db := setupResolverDB(t)
	ownerID := uuid.New()
	assetID := uuid.New()
	seedOwnedAsset(t, db, models.ParadigmAssetKindDiagram, assetID, ownerID)
	firstID := seedParadigm(t, db, ownerID, "布局章法", "布局正文", models.ParadigmOriginSystem)
	secondID := seedParadigm(t, db, ownerID, "风格章法", "风格正文", models.ParadigmOriginFusion)
	seedLink(t, db, firstID, models.ParadigmAssetKindDiagram, assetID)
	seedLink(t, db, secondID, models.ParadigmAssetKindDiagram, assetID)
	seedVersion(t, db, firstID, 3, "冻结")

	got, err := NewResolver(db).Resolve(context.Background(), ownerID, []Reference{{
		Kind: ReferenceKindAsset, AssetKind: models.ParadigmAssetKindDiagram, ID: assetID.String(),
	}})
	if err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if len(got.ResolvedReferences) != 2 {
		t.Fatalf("resolved len = %d, want 2", len(got.ResolvedReferences))
	}
	seen := map[uuid.UUID]ResolvedReference{}
	for _, ref := range got.ResolvedReferences {
		seen[ref.ParadigmID] = ref
		if ref.ViaAsset == nil || ref.ViaAsset.AssetKind != models.ParadigmAssetKindDiagram || ref.ViaAsset.ID != assetID {
			t.Fatalf("via_asset = %+v, want diagram/%s", ref.ViaAsset, assetID)
		}
	}
	if seen[firstID].LatestVersionNo != 3 || seen[secondID].LatestVersionNo != 0 {
		t.Fatalf("latest versions = %+v", seen)
	}
	if !strings.Contains(got.PromptSection, "布局正文") || !strings.Contains(got.PromptSection, "风格正文") {
		t.Fatalf("asset prompt omitted linked paradigms: %q", got.PromptSection)
	}
}

func TestResolveFailsClosedForForeignOwner(t *testing.T) {
	db := setupResolverDB(t)
	ownerID := uuid.New()
	otherID := uuid.New()
	paradigmID := seedParadigm(t, db, otherID, "别人的范式", "secret", models.ParadigmOriginUser)
	assetID := uuid.New()
	seedOwnedAsset(t, db, models.ParadigmAssetKindDocument, assetID, otherID)

	for _, ref := range []Reference{
		{Kind: ReferenceKindParadigm, ID: paradigmID.String()},
		{Kind: ReferenceKindAsset, AssetKind: models.ParadigmAssetKindDocument, ID: assetID.String()},
	} {
		_, err := NewResolver(db).Resolve(context.Background(), ownerID, []Reference{ref})
		if !errors.Is(err, ErrReferenceNotFound) {
			t.Fatalf("ref %+v err = %v, want ErrReferenceNotFound", ref, err)
		}
	}
}

// 202607160953 收编对等钉子：他人 public 范式（平台章法）可被引用合参；
// 他人 private 仍 fail-closed（上一测试）。
func TestResolveAllowsForeignPublicParadigm(t *testing.T) {
	db := setupResolverDB(t)
	ownerID := uuid.New()
	platformID := uuid.New()
	paradigmID := uuid.New()
	if err := db.Exec(`INSERT INTO paradigms (id, owner_id, visibility, origin, title, body_markdown, updated_at) VALUES (?, ?, 'public', ?, ?, ?, CURRENT_TIMESTAMP)`,
		paradigmID, platformID, models.ParadigmOriginSystem, "技术设计文档", "章法正文").Error; err != nil {
		t.Fatalf("seed public paradigm: %v", err)
	}

	got, err := NewResolver(db).Resolve(context.Background(), ownerID, []Reference{
		{Kind: ReferenceKindParadigm, ID: paradigmID.String()},
	})
	if err != nil {
		t.Fatalf("Resolve foreign public paradigm: %v", err)
	}
	if len(got.ResolvedReferences) != 1 || got.ResolvedReferences[0].ParadigmID != paradigmID {
		t.Fatalf("resolved = %#v, want the public paradigm", got.ResolvedReferences)
	}
}

func TestResolveProportionallyTruncatesAtTotalBudget(t *testing.T) {
	db := setupResolverDB(t)
	ownerID := uuid.New()
	firstID := seedParadigm(t, db, ownerID, "长一", strings.Repeat("甲", 80), models.ParadigmOriginUser)
	secondID := seedParadigm(t, db, ownerID, "长二", strings.Repeat("乙", 40), models.ParadigmOriginUser)

	totalBudget := len([]rune(guidancePromptPreamble)) + 60
	got, err := NewResolver(db, WithTotalCharBudget(totalBudget)).Resolve(context.Background(), ownerID, []Reference{
		{Kind: ReferenceKindParadigm, ID: firstID.String()},
		{Kind: ReferenceKindParadigm, ID: secondID.String()},
	})
	if err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if len([]rune(got.GuidanceMarkdown)) > 60 {
		t.Fatalf("guidance runes = %d, want <= 60", len([]rune(got.GuidanceMarkdown)))
	}
	if len([]rune(got.PromptSection)) > totalBudget {
		t.Fatalf("prompt runes = %d, want <= %d", len([]rune(got.PromptSection)), totalBudget)
	}
	for _, ref := range got.ResolvedReferences {
		if !ref.Truncated {
			t.Fatalf("resolved ref not marked truncated: %+v", ref)
		}
	}
	if strings.Count(got.GuidanceMarkdown, "甲") != 40 || strings.Count(got.GuidanceMarkdown, "乙") != 20 {
		t.Fatalf("proportional truncation = %q, want 40/20", got.GuidanceMarkdown)
	}
}

func TestResolveCapsFinalPromptAndDeduplicatesExactReferences(t *testing.T) {
	db := setupResolverDB(t)
	ownerID := uuid.New()
	paradigmID := seedParadigm(t, db, ownerID, strings.Repeat("长", 5000), "", models.ParadigmOriginUser)
	refs := make([]Reference, 200)
	for i := range refs {
		refs[i] = Reference{Kind: ReferenceKindParadigm, ID: paradigmID.String()}
	}

	const budget = 120
	got, err := NewResolver(db, WithTotalCharBudget(budget)).Resolve(context.Background(), ownerID, refs)
	if err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if len(got.ResolvedReferences) != 1 {
		t.Fatalf("resolved duplicates = %d, want 1", len(got.ResolvedReferences))
	}
	if len([]rune(got.PromptSection)) > budget {
		t.Fatalf("final prompt runes = %d, want <= %d", len([]rune(got.PromptSection)), budget)
	}
	if strings.Contains(got.PromptSection, strings.Repeat("长", 20)) {
		t.Fatalf("metadata title leaked into bounded prompt: %q", got.PromptSection)
	}
}

func setupResolverDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	for _, statement := range []string{
		`CREATE TABLE projects (id text primary key, owner_id text not null)`,
		`CREATE TABLE documents (id text primary key, owner_id text not null)`,
		`CREATE TABLE diagram_sets (id text primary key, owner_id text not null)`,
		`CREATE TABLE paradigms (id text primary key, owner_id text not null, visibility text not null default 'private', origin text not null, title text not null, body_markdown text not null, updated_at datetime)`,
		`CREATE TABLE paradigm_versions (id text primary key, paradigm_id text not null, version_no integer not null, body_markdown text not null)`,
		`CREATE TABLE paradigm_asset_links (id text primary key, paradigm_id text not null, asset_kind text not null, asset_id text not null, link_origin text not null)`,
	} {
		if err := db.Exec(statement).Error; err != nil {
			t.Fatalf("schema: %v", err)
		}
	}
	return db
}

func seedParadigm(t *testing.T, db *gorm.DB, ownerID uuid.UUID, title, body string, origin models.ParadigmOrigin) uuid.UUID {
	t.Helper()
	id := uuid.New()
	if err := db.Exec(`INSERT INTO paradigms (id, owner_id, origin, title, body_markdown, updated_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`, id, ownerID, origin, title, body).Error; err != nil {
		t.Fatalf("seed paradigm: %v", err)
	}
	return id
}

func seedVersion(t *testing.T, db *gorm.DB, paradigmID uuid.UUID, versionNo int, body string) {
	t.Helper()
	if err := db.Exec(`INSERT INTO paradigm_versions (id, paradigm_id, version_no, body_markdown) VALUES (?, ?, ?, ?)`, uuid.New(), paradigmID, versionNo, body).Error; err != nil {
		t.Fatalf("seed version: %v", err)
	}
}

func seedOwnedAsset(t *testing.T, db *gorm.DB, kind models.ParadigmAssetKind, assetID, ownerID uuid.UUID) {
	t.Helper()
	table := map[models.ParadigmAssetKind]string{
		models.ParadigmAssetKindCodeset:  "projects",
		models.ParadigmAssetKindDocument: "documents",
		models.ParadigmAssetKindDiagram:  "diagram_sets",
	}[kind]
	if err := db.Exec("INSERT INTO "+table+" (id, owner_id) VALUES (?, ?)", assetID, ownerID).Error; err != nil {
		t.Fatalf("seed asset: %v", err)
	}
}

func seedLink(t *testing.T, db *gorm.DB, paradigmID uuid.UUID, kind models.ParadigmAssetKind, assetID uuid.UUID) {
	t.Helper()
	if err := db.Exec(`INSERT INTO paradigm_asset_links (id, paradigm_id, asset_kind, asset_id, link_origin) VALUES (?, ?, ?, ?, 'manual')`, uuid.New(), paradigmID, kind, assetID).Error; err != nil {
		t.Fatalf("seed link: %v", err)
	}
}
