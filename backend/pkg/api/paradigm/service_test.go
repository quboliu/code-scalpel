package paradigm

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestServiceCRUDOwnerScopeAndFilters(t *testing.T) {
	db, service := newTestService(t)
	ctx := context.Background()
	ownerID := uuid.New()
	otherOwnerID := uuid.New()

	created, err := service.CreateParadigm(ctx, ownerID, CreateParadigmRequest{
		TargetKind:    models.ParadigmTargetKindCodeset,
		Title:         "  Contract first  ",
		Summary:       "summary",
		BodyMarkdown:  "# body",
		Applicability: "backend services",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	if created.ID == uuid.Nil || created.OwnerID != ownerID {
		t.Fatalf("server ownership fields = id %s owner %s", created.ID, created.OwnerID)
	}
	if created.Visibility != models.ParadigmVisibilityPrivate || created.Origin != models.ParadigmOriginUser {
		t.Fatalf("server identity fields = visibility %q origin %q", created.Visibility, created.Origin)
	}
	if created.Title != "Contract first" || created.Engine != nil || created.UserEdited {
		t.Fatalf("normalized/fixed fields = title %q engine %v user_edited %v", created.Title, created.Engine, created.UserEdited)
	}
	if created.SourceMeta != "{}" || created.ForkedFrom != nil || created.PublishedVersionID != nil {
		t.Fatalf("server provenance fields = source_meta %q fork %v published %v", created.SourceMeta, created.ForkedFrom, created.PublishedVersionID)
	}

	systemDocument := seedParadigm(t, db, ownerID, models.ParadigmTargetKindDocument, models.ParadigmOriginSystem, "system document", "doc body")
	fusionCodeset := seedParadigm(t, db, ownerID, models.ParadigmTargetKindCodeset, models.ParadigmOriginFusion, "fusion codeset", "fusion body")
	other := seedParadigm(t, db, otherOwnerID, models.ParadigmTargetKindCodeset, models.ParadigmOriginUser, "other", "other body")

	assertParadigmIDs(t, mustListParadigms(t, service, ownerID, ParadigmListFilter{TargetKind: models.ParadigmTargetKindCodeset}), created.ID, fusionCodeset.ID)
	assertParadigmIDs(t, mustListParadigms(t, service, ownerID, ParadigmListFilter{Origin: models.ParadigmOriginSystem}), systemDocument.ID)
	assertParadigmIDs(t, mustListParadigms(t, service, ownerID, ParadigmListFilter{
		TargetKind: models.ParadigmTargetKindCodeset,
		Origin:     models.ParadigmOriginFusion,
	}), fusionCodeset.ID)
	assertParadigmIDs(t, mustListParadigms(t, service, otherOwnerID, ParadigmListFilter{}), other.ID)

	if _, err := service.GetParadigm(ctx, otherOwnerID, created.ID); !errors.Is(err, ErrParadigmNotFound) {
		t.Fatalf("cross-owner Get error = %v, want ErrParadigmNotFound", err)
	}
	newTitle := "Updated title"
	newSummary := "updated summary"
	newBody := "# updated"
	newApplicability := "updated applicability"
	updated, err := service.UpdateParadigm(ctx, ownerID, created.ID, UpdateParadigmRequest{
		Title:         &newTitle,
		Summary:       &newSummary,
		BodyMarkdown:  &newBody,
		Applicability: &newApplicability,
	})
	if err != nil {
		t.Fatalf("UpdateParadigm: %v", err)
	}
	if updated.Title != newTitle || updated.Summary != newSummary || updated.BodyMarkdown != newBody || updated.Applicability != newApplicability {
		t.Fatalf("updated row = %#v", updated)
	}
	if updated.UserEdited {
		t.Fatal("user-origin update must not set user_edited")
	}
	if _, err := service.UpdateParadigm(ctx, otherOwnerID, created.ID, UpdateParadigmRequest{Summary: &newSummary}); !errors.Is(err, ErrParadigmNotFound) {
		t.Fatalf("cross-owner Update error = %v, want ErrParadigmNotFound", err)
	}
	if err := service.DeleteParadigm(ctx, otherOwnerID, created.ID); !errors.Is(err, ErrParadigmNotFound) {
		t.Fatalf("cross-owner Delete error = %v, want ErrParadigmNotFound", err)
	}
	if _, err := service.GetParadigm(ctx, ownerID, created.ID); err != nil {
		t.Fatalf("cross-owner Delete changed row: %v", err)
	}
	if err := service.DeleteParadigm(ctx, ownerID, created.ID); err != nil {
		t.Fatalf("DeleteParadigm: %v", err)
	}
	if _, err := service.GetParadigm(ctx, ownerID, created.ID); !errors.Is(err, ErrParadigmNotFound) {
		t.Fatalf("Get after delete error = %v, want ErrParadigmNotFound", err)
	}
}

func TestPersistSystemPipelineParadigmIsPipelineOnlyAndRefreshesAutoIdentity(t *testing.T) {
	db, service := newTestService(t)
	ownerID, projectID := uuid.New(), uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindCodeset, projectID, ownerID)
	first, err := service.PersistSystemPipelineParadigm(t.Context(), SystemPipelineInput{
		OwnerID: ownerID, AssetKind: models.ParadigmAssetKindCodeset, AssetID: projectID, TargetKind: models.ParadigmTargetKindCodeset,
		Title: "系统范式", Summary: "摘要", BodyMarkdown: "# v1", Applicability: "适用", SourceMeta: `{"extraction_job_id":"first"}`,
	})
	if err != nil {
		t.Fatalf("PersistSystemPipelineParadigm: %v", err)
	}
	if first.Origin != models.ParadigmOriginSystem || first.Visibility != models.ParadigmVisibilityPrivate {
		t.Fatalf("system identity = %#v", first)
	}
	var link models.ParadigmAssetLink
	if err := db.First(&link).Error; err != nil {
		t.Fatal(err)
	}
	if link.LinkOrigin != models.ParadigmLinkOriginAuto || link.AssetID != projectID || link.CreatedBy != ownerID {
		t.Fatalf("auto link = %#v", link)
	}
	second, err := service.PersistSystemPipelineParadigm(t.Context(), SystemPipelineInput{
		OwnerID: ownerID, AssetKind: models.ParadigmAssetKindCodeset, AssetID: projectID, TargetKind: models.ParadigmTargetKindCodeset,
		Title: "系统范式 v2", Summary: "摘要 v2", BodyMarkdown: "# v2", Applicability: "适用 v2", SourceMeta: `{"extraction_job_id":"second"}`,
	})
	if err != nil {
		t.Fatalf("refresh system paradigm: %v", err)
	}
	if second.ID != first.ID || second.BodyMarkdown != "# v2" {
		t.Fatalf("refreshed row = %#v", second)
	}
	var versions []models.ParadigmVersion
	if err := db.Find(&versions).Error; err != nil {
		t.Fatal(err)
	}
	if len(versions) != 1 || versions[0].BodyMarkdown != "# v1" || versions[0].CreatedBy != ownerID {
		t.Fatalf("versions = %#v", versions)
	}
	if err := db.Model(&models.Paradigm{}).Where("id = ?", first.ID).Update("user_edited", true).Error; err != nil {
		t.Fatal(err)
	}
	if _, err := service.PersistSystemPipelineParadigm(t.Context(), SystemPipelineInput{
		OwnerID: ownerID, AssetKind: models.ParadigmAssetKindCodeset, AssetID: projectID, TargetKind: models.ParadigmTargetKindCodeset,
		Title: "不应覆盖", Summary: "摘要", BodyMarkdown: "# v3", Applicability: "适用", SourceMeta: `{"extraction_job_id":"third"}`,
	}); !errors.Is(err, ErrSystemPipelineUserEdited) {
		t.Fatalf("user-edited pipeline error = %v", err)
	}
	if _, err := service.CreateParadigm(t.Context(), ownerID, CreateParadigmRequest{TargetKind: models.ParadigmTargetKindCodeset, Origin: models.ParadigmOriginSystem, Title: "伪造"}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("public system origin must stay rejected: %v", err)
	}
}

func TestServiceUpdateUserEditedOnlyOnFirstActualSystemChange(t *testing.T) {
	db, service := newTestService(t)
	ctx := context.Background()
	ownerID := uuid.New()

	system := seedParadigm(t, db, ownerID, models.ParadigmTargetKindCodeset, models.ParadigmOriginSystem, "system", "same body")
	sameBody := system.BodyMarkdown
	unchanged, err := service.UpdateParadigm(ctx, ownerID, system.ID, UpdateParadigmRequest{BodyMarkdown: &sameBody})
	if err != nil {
		t.Fatalf("same-value system update: %v", err)
	}
	if unchanged.UserEdited {
		t.Fatal("same-value patch must not set user_edited")
	}

	changedSummary := "human change"
	changed, err := service.UpdateParadigm(ctx, ownerID, system.ID, UpdateParadigmRequest{Summary: &changedSummary})
	if err != nil {
		t.Fatalf("actual system update: %v", err)
	}
	if !changed.UserEdited {
		t.Fatal("first actual system patch must set user_edited")
	}
	secondBody := "second human change"
	changed, err = service.UpdateParadigm(ctx, ownerID, system.ID, UpdateParadigmRequest{BodyMarkdown: &secondBody})
	if err != nil || !changed.UserEdited {
		t.Fatalf("subsequent system update = row %#v err %v", changed, err)
	}

	for _, origin := range []models.ParadigmOrigin{models.ParadigmOriginUser, models.ParadigmOriginFusion} {
		row := seedParadigm(t, db, ownerID, models.ParadigmTargetKindDocument, origin, string(origin), "body")
		body := "changed " + string(origin)
		updated, err := service.UpdateParadigm(ctx, ownerID, row.ID, UpdateParadigmRequest{BodyMarkdown: &body})
		if err != nil {
			t.Fatalf("%s update: %v", origin, err)
		}
		if updated.UserEdited {
			t.Fatalf("%s-origin update must not set user_edited", origin)
		}
	}
}

func TestServiceFreezeAndListVersions(t *testing.T) {
	_, service := newTestService(t)
	ctx := context.Background()
	ownerID := uuid.New()
	otherOwnerID := uuid.New()
	row := mustCreateParadigm(t, service, ownerID, models.ParadigmTargetKindDocument, nil, "v1 body")

	v1, err := service.FreezeVersion(ctx, ownerID, row.ID, FreezeVersionRequest{Label: " first "})
	if err != nil {
		t.Fatalf("FreezeVersion v1: %v", err)
	}
	if v1.VersionNo != 1 || v1.BodyMarkdown != "v1 body" || v1.Label != "first" || v1.CreatedBy != ownerID {
		t.Fatalf("v1 = %#v", v1)
	}
	v2Body := "v2 body"
	if _, err := service.UpdateParadigm(ctx, ownerID, row.ID, UpdateParadigmRequest{BodyMarkdown: &v2Body}); err != nil {
		t.Fatalf("update before v2: %v", err)
	}
	v2, err := service.FreezeVersion(ctx, ownerID, row.ID, FreezeVersionRequest{Label: "second"})
	if err != nil {
		t.Fatalf("FreezeVersion v2: %v", err)
	}
	if v2.VersionNo != 2 || v2.BodyMarkdown != v2Body || v2.Label != "second" || v2.CreatedBy != ownerID {
		t.Fatalf("v2 = %#v", v2)
	}
	if v1.BodyMarkdown != "v1 body" {
		t.Fatalf("v1 snapshot changed to %q", v1.BodyMarkdown)
	}

	versions, err := service.ListVersions(ctx, ownerID, row.ID)
	if err != nil {
		t.Fatalf("ListVersions: %v", err)
	}
	if len(versions) != 2 || versions[0].VersionNo != 2 || versions[1].VersionNo != 1 {
		t.Fatalf("versions order = %#v", versions)
	}
	if _, err := service.FreezeVersion(ctx, otherOwnerID, row.ID, FreezeVersionRequest{}); !errors.Is(err, ErrParadigmNotFound) {
		t.Fatalf("cross-owner Freeze error = %v, want ErrParadigmNotFound", err)
	}
	if _, err := service.ListVersions(ctx, otherOwnerID, row.ID); !errors.Is(err, ErrParadigmNotFound) {
		t.Fatalf("cross-owner ListVersions error = %v, want ErrParadigmNotFound", err)
	}
}

func TestServiceBiLinksAcrossAllAssetKinds(t *testing.T) {
	db, service := newTestService(t)
	ctx := context.Background()
	ownerID := uuid.New()
	otherOwnerID := uuid.New()
	paradigm := mustCreateParadigm(t, service, ownerID, models.ParadigmTargetKindCodeset, nil, "body")
	otherParadigm := mustCreateParadigm(t, service, otherOwnerID, models.ParadigmTargetKindCodeset, nil, "other body")

	assets := map[models.ParadigmAssetKind]uuid.UUID{
		models.ParadigmAssetKindCodeset:  uuid.New(),
		models.ParadigmAssetKindDocument: uuid.New(),
		models.ParadigmAssetKindDiagram:  uuid.New(),
	}
	otherAssets := map[models.ParadigmAssetKind]uuid.UUID{}
	for kind, assetID := range assets {
		insertAsset(t, db, kind, assetID, ownerID)
		otherAssets[kind] = uuid.New()
		insertAsset(t, db, kind, otherAssets[kind], otherOwnerID)

		link, err := service.CreateLink(ctx, ownerID, paradigm.ID, CreateLinkRequest{
			AssetKind: kind,
			AssetID:   assetID.String(),
		})
		if err != nil {
			t.Fatalf("CreateLink %s: %v", kind, err)
		}
		if link.LinkOrigin != models.ParadigmLinkOriginManual || link.CreatedBy != ownerID {
			t.Fatalf("link %s defaults = %#v", kind, link)
		}
		if _, err := service.CreateLink(ctx, ownerID, paradigm.ID, CreateLinkRequest{
			AssetKind: kind,
			AssetID:   assetID.String(),
		}); !errors.Is(err, ErrLinkAlreadyExists) {
			t.Fatalf("duplicate %s error = %v, want ErrLinkAlreadyExists", kind, err)
		}
		byAsset, extraction, err := service.ListParadigmsByAsset(ctx, ownerID, kind, assetID)
		if err != nil {
			t.Fatalf("ListParadigmsByAsset %s: %v", kind, err)
		}
		assertParadigmIDs(t, byAsset, paradigm.ID)
		if extraction != nil {
			t.Fatalf("ListParadigmsByAsset %s extraction = %#v, want nil without job", kind, extraction)
		}
		if _, _, err := service.ListParadigmsByAsset(ctx, otherOwnerID, kind, assetID); !errors.Is(err, ErrAssetNotFound) {
			t.Fatalf("cross-owner asset query %s error = %v, want ErrAssetNotFound", kind, err)
		}
		if _, err := service.CreateLink(ctx, ownerID, paradigm.ID, CreateLinkRequest{
			AssetKind: kind,
			AssetID:   otherAssets[kind].String(),
		}); !errors.Is(err, ErrAssetNotFound) {
			t.Fatalf("cross-owner asset link %s error = %v, want ErrAssetNotFound", kind, err)
		}
	}

	links, err := service.ListLinksByParadigm(ctx, ownerID, paradigm.ID)
	if err != nil {
		t.Fatalf("ListLinksByParadigm: %v", err)
	}
	if len(links) != len(assets) {
		t.Fatalf("link count = %d, want %d", len(links), len(assets))
	}
	if _, err := service.ListLinksByParadigm(ctx, otherOwnerID, paradigm.ID); !errors.Is(err, ErrParadigmNotFound) {
		t.Fatalf("cross-owner reverse links error = %v, want ErrParadigmNotFound", err)
	}
	if _, err := service.CreateLink(ctx, ownerID, otherParadigm.ID, CreateLinkRequest{
		AssetKind: models.ParadigmAssetKindCodeset,
		AssetID:   assets[models.ParadigmAssetKindCodeset].String(),
	}); !errors.Is(err, ErrParadigmNotFound) {
		t.Fatalf("cross-owner paradigm link error = %v, want ErrParadigmNotFound", err)
	}

	deleted := links[0]
	if err := service.DeleteLink(ctx, otherOwnerID, paradigm.ID, deleted.ID); !errors.Is(err, ErrParadigmNotFound) {
		t.Fatalf("cross-owner DeleteLink error = %v, want ErrParadigmNotFound", err)
	}
	if err := service.DeleteLink(ctx, ownerID, paradigm.ID, deleted.ID); err != nil {
		t.Fatalf("DeleteLink: %v", err)
	}
	if err := service.DeleteLink(ctx, ownerID, paradigm.ID, deleted.ID); !errors.Is(err, ErrLinkNotFound) {
		t.Fatalf("repeat DeleteLink error = %v, want ErrLinkNotFound", err)
	}
	links, err = service.ListLinksByParadigm(ctx, ownerID, paradigm.ID)
	if err != nil || len(links) != len(assets)-1 {
		t.Fatalf("links after delete = %d err %v", len(links), err)
	}
}

func TestServiceCreateLinkRejectsPublicAutoOrigin(t *testing.T) {
	db, service := newTestService(t)
	ctx := context.Background()
	ownerID := uuid.New()
	paradigm := mustCreateParadigm(t, service, ownerID, models.ParadigmTargetKindDocument, nil, "body")
	assetID := uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindDocument, assetID, ownerID)

	if _, err := service.CreateLink(ctx, ownerID, paradigm.ID, CreateLinkRequest{
		AssetKind:  models.ParadigmAssetKindDocument,
		AssetID:    assetID.String(),
		LinkOrigin: models.ParadigmLinkOriginAuto,
	}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("auto link error = %v, want ErrInvalidRequest", err)
	}
	var count int64
	if err := db.Model(&models.ParadigmAssetLink{}).Count(&count).Error; err != nil {
		t.Fatalf("count links after rejected auto origin: %v", err)
	}
	if count != 0 {
		t.Fatalf("links after rejected auto origin = %d, want 0", count)
	}

	link, err := service.CreateLink(ctx, ownerID, paradigm.ID, CreateLinkRequest{
		AssetKind:  models.ParadigmAssetKindDocument,
		AssetID:    assetID.String(),
		LinkOrigin: models.ParadigmLinkOriginFusionInherit,
	})
	if err != nil {
		t.Fatalf("fusion-inherit link: %v", err)
	}
	if link.LinkOrigin != models.ParadigmLinkOriginFusionInherit {
		t.Fatalf("fusion-inherit link origin = %q", link.LinkOrigin)
	}
}

func TestServiceByAssetReturnsLatestExtractionJobAfterOwnerCheck(t *testing.T) {
	db, service := newTestService(t)
	ctx := context.Background()
	ownerID := uuid.New()
	otherOwnerID := uuid.New()
	assetID := uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindDocument, assetID, ownerID)
	paradigm := mustCreateParadigm(t, service, ownerID, models.ParadigmTargetKindDocument, nil, "body")
	if _, err := service.CreateLink(ctx, ownerID, paradigm.ID, CreateLinkRequest{
		AssetKind: models.ParadigmAssetKindDocument,
		AssetID:   assetID.String(),
	}); err != nil {
		t.Fatalf("CreateLink: %v", err)
	}

	older := time.Date(2026, 7, 15, 10, 0, 0, 0, time.UTC)
	latest := older.Add(time.Minute)
	insertExtractionJob(t, db, uuid.New(), models.ParadigmAssetKindDocument, assetID, models.ParadigmExtractionJobSuccess, "", older)
	latestID := uuid.New()
	insertExtractionJob(t, db, latestID, models.ParadigmAssetKindDocument, assetID, models.ParadigmExtractionJobFailed, "provider unavailable", latest)

	rows, job, err := service.ListParadigmsByAsset(ctx, ownerID, models.ParadigmAssetKindDocument, assetID)
	if err != nil {
		t.Fatalf("ListParadigmsByAsset: %v", err)
	}
	assertParadigmIDs(t, rows, paradigm.ID)
	if job == nil || job.ID != latestID || job.Status != models.ParadigmExtractionJobFailed || job.Error != "provider unavailable" {
		t.Fatalf("latest extraction job = %#v", job)
	}

	if _, leakedJob, err := service.ListParadigmsByAsset(ctx, otherOwnerID, models.ParadigmAssetKindDocument, assetID); !errors.Is(err, ErrAssetNotFound) {
		t.Fatalf("cross-owner by-asset error = %v, want ErrAssetNotFound", err)
	} else if leakedJob != nil {
		t.Fatalf("cross-owner by-asset leaked extraction job %#v", leakedJob)
	}
}

func TestServiceDeleteCascadesVersionsAndLinks(t *testing.T) {
	db, service := newTestService(t)
	ctx := context.Background()
	ownerID := uuid.New()
	row := mustCreateParadigm(t, service, ownerID, models.ParadigmTargetKindCodeset, nil, "body")
	if _, err := service.FreezeVersion(ctx, ownerID, row.ID, FreezeVersionRequest{}); err != nil {
		t.Fatalf("FreezeVersion: %v", err)
	}
	assetID := uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindCodeset, assetID, ownerID)
	if _, err := service.CreateLink(ctx, ownerID, row.ID, CreateLinkRequest{
		AssetKind: models.ParadigmAssetKindCodeset,
		AssetID:   assetID.String(),
	}); err != nil {
		t.Fatalf("CreateLink: %v", err)
	}
	if err := service.DeleteParadigm(ctx, ownerID, row.ID); err != nil {
		t.Fatalf("DeleteParadigm: %v", err)
	}

	for table, idColumn := range map[string]string{
		"paradigms":            "id",
		"paradigm_versions":    "paradigm_id",
		"paradigm_asset_links": "paradigm_id",
	} {
		var count int64
		if err := db.Table(table).Where(idColumn+" = ?", row.ID).Count(&count).Error; err != nil {
			t.Fatalf("count %s: %v", table, err)
		}
		if count != 0 {
			t.Fatalf("%s rows after delete = %d", table, count)
		}
	}
}

func TestServiceRejectsInvalidEnumsAndEngineBoundaries(t *testing.T) {
	db, service := newTestService(t)
	ctx := context.Background()
	ownerID := uuid.New()
	engine := "mermaid"
	emptyEngine := "   "

	createCases := []struct {
		name string
		req  CreateParadigmRequest
	}{
		{name: "unknown target", req: CreateParadigmRequest{TargetKind: "unknown", Title: "x"}},
		{name: "diagram missing engine", req: CreateParadigmRequest{TargetKind: models.ParadigmTargetKindDiagram, Title: "x"}},
		{name: "diagram blank engine", req: CreateParadigmRequest{TargetKind: models.ParadigmTargetKindDiagram, Title: "x", Engine: &emptyEngine}},
		{name: "non-diagram engine", req: CreateParadigmRequest{TargetKind: models.ParadigmTargetKindDocument, Title: "x", Engine: &engine}},
		{name: "blank title", req: CreateParadigmRequest{TargetKind: models.ParadigmTargetKindCodeset, Title: "  "}},
	}
	for _, tc := range createCases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := service.CreateParadigm(ctx, ownerID, tc.req); !errors.Is(err, ErrInvalidRequest) {
				t.Fatalf("error = %v, want ErrInvalidRequest", err)
			}
		})
	}
	validDiagram := mustCreateParadigm(t, service, ownerID, models.ParadigmTargetKindDiagram, &engine, "body")
	if validDiagram.Engine == nil || *validDiagram.Engine != engine {
		t.Fatalf("diagram engine = %v", validDiagram.Engine)
	}
	if _, err := service.ListParadigms(ctx, ownerID, ParadigmListFilter{TargetKind: "unknown"}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("invalid target filter error = %v", err)
	}
	if _, err := service.ListParadigms(ctx, ownerID, ParadigmListFilter{Origin: "unknown"}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("invalid origin filter error = %v", err)
	}
	if _, err := service.UpdateParadigm(ctx, ownerID, validDiagram.ID, UpdateParadigmRequest{}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("empty patch error = %v", err)
	}
	blankTitle := " "
	if _, err := service.UpdateParadigm(ctx, ownerID, validDiagram.ID, UpdateParadigmRequest{Title: &blankTitle}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("blank title patch error = %v", err)
	}

	assetID := uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindDiagram, assetID, ownerID)
	if _, err := service.CreateLink(ctx, ownerID, validDiagram.ID, CreateLinkRequest{
		AssetKind: "unknown",
		AssetID:   assetID.String(),
	}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("invalid asset kind error = %v", err)
	}
	if _, err := service.CreateLink(ctx, ownerID, validDiagram.ID, CreateLinkRequest{
		AssetKind: models.ParadigmAssetKindDiagram,
		AssetID:   "not-a-uuid",
	}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("invalid asset id error = %v", err)
	}
	if _, err := service.CreateLink(ctx, ownerID, validDiagram.ID, CreateLinkRequest{
		AssetKind:  models.ParadigmAssetKindDiagram,
		AssetID:    assetID.String(),
		LinkOrigin: "unknown",
	}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("invalid link origin error = %v", err)
	}
	if _, _, err := service.ListParadigmsByAsset(ctx, ownerID, "unknown", assetID); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("invalid by-asset kind error = %v", err)
	}
}

func newTestService(t *testing.T) (*gorm.DB, *Service) {
	t.Helper()
	dsn := "file:" + uuid.NewString() + "?mode=memory&cache=shared"
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("sqlite sql.DB: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = sqlDB.Close() })

	ddl := []string{
		`CREATE TABLE paradigms (
			id TEXT PRIMARY KEY,
			owner_id TEXT NOT NULL,
			visibility TEXT NOT NULL,
			target_kind TEXT NOT NULL,
			origin TEXT NOT NULL,
			title TEXT NOT NULL,
			summary TEXT NOT NULL,
			body_markdown TEXT NOT NULL,
			engine TEXT NULL,
			applicability TEXT NOT NULL,
			user_edited BOOLEAN NOT NULL DEFAULT FALSE,
			forked_from TEXT NULL,
			published_version_id TEXT NULL,
			source_meta JSON NOT NULL DEFAULT '{}',
			created_at DATETIME,
			updated_at DATETIME
		)`,
		`CREATE TABLE paradigm_versions (
			id TEXT PRIMARY KEY,
			paradigm_id TEXT NOT NULL,
			version_no INTEGER NOT NULL,
			body_markdown TEXT NOT NULL,
			label TEXT NOT NULL,
			created_by TEXT NOT NULL,
			created_at DATETIME
		)`,
		`CREATE TABLE paradigm_asset_links (
			id TEXT PRIMARY KEY,
			paradigm_id TEXT NOT NULL,
			asset_kind TEXT NOT NULL,
			asset_id TEXT NOT NULL,
			link_origin TEXT NOT NULL,
			created_by TEXT NOT NULL,
			created_at DATETIME,
			UNIQUE (paradigm_id, asset_kind, asset_id)
		)`,
		`CREATE TABLE paradigm_extraction_jobs (
			id TEXT PRIMARY KEY,
			asset_kind TEXT NOT NULL,
			asset_id TEXT NOT NULL,
			status TEXT NOT NULL,
			error TEXT NOT NULL DEFAULT '',
			attempts INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME,
			updated_at DATETIME
		)`,
		`CREATE TABLE projects (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', language TEXT NOT NULL DEFAULT '', deleted_at DATETIME NULL)`,
		`CREATE TABLE documents (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', content TEXT NOT NULL DEFAULT '', markdown TEXT NOT NULL DEFAULT '')`,
		`CREATE TABLE diagram_sets (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', engine TEXT NOT NULL DEFAULT '')`,
		`CREATE TABLE project_space_profile_groups (project_id TEXT PRIMARY KEY, zh_revision_id TEXT NULL, en_revision_id TEXT NULL)`,
		`CREATE TABLE project_space_revisions (id TEXT PRIMARY KEY, content_text TEXT NOT NULL DEFAULT '')`,
	}
	for _, statement := range ddl {
		if err := db.Exec(statement).Error; err != nil {
			t.Fatalf("create test schema: %v\n%s", err, statement)
		}
	}
	return db, NewService(NewGormRepository(db))
}

func mustCreateParadigm(t *testing.T, service *Service, ownerID uuid.UUID, targetKind models.ParadigmTargetKind, engine *string, body string) *models.Paradigm {
	t.Helper()
	row, err := service.CreateParadigm(context.Background(), ownerID, CreateParadigmRequest{
		TargetKind:   targetKind,
		Title:        "test paradigm",
		BodyMarkdown: body,
		Engine:       engine,
	})
	if err != nil {
		t.Fatalf("CreateParadigm fixture: %v", err)
	}
	return row
}

func seedParadigm(t *testing.T, db *gorm.DB, ownerID uuid.UUID, targetKind models.ParadigmTargetKind, origin models.ParadigmOrigin, title, body string) *models.Paradigm {
	t.Helper()
	var engine *string
	if targetKind == models.ParadigmTargetKindDiagram {
		value := "mermaid"
		engine = &value
	}
	row := &models.Paradigm{
		ID:            uuid.New(),
		OwnerID:       ownerID,
		Visibility:    models.ParadigmVisibilityPrivate,
		TargetKind:    targetKind,
		Origin:        origin,
		Title:         title,
		Summary:       "summary",
		BodyMarkdown:  body,
		Engine:        engine,
		Applicability: "applicability",
		SourceMeta:    "{}",
	}
	if err := db.Create(row).Error; err != nil {
		t.Fatalf("seed paradigm: %v", err)
	}
	return row
}

func insertAsset(t *testing.T, db *gorm.DB, kind models.ParadigmAssetKind, assetID, ownerID uuid.UUID) {
	t.Helper()
	var query string
	switch kind {
	case models.ParadigmAssetKindCodeset:
		query = "INSERT INTO projects (id, owner_id, deleted_at) VALUES (?, ?, NULL)"
	case models.ParadigmAssetKindDocument:
		query = "INSERT INTO documents (id, owner_id) VALUES (?, ?)"
	case models.ParadigmAssetKindDiagram:
		query = "INSERT INTO diagram_sets (id, owner_id) VALUES (?, ?)"
	default:
		t.Fatalf("unsupported fixture asset kind %q", kind)
	}
	if err := db.Exec(query, assetID, ownerID).Error; err != nil {
		t.Fatalf("insert %s asset: %v", kind, err)
	}
}

func insertExtractionJob(t *testing.T, db *gorm.DB, id uuid.UUID, kind models.ParadigmAssetKind, assetID uuid.UUID, status models.ParadigmExtractionJobStatus, jobError string, createdAt time.Time) {
	t.Helper()
	if err := db.Exec(
		`INSERT INTO paradigm_extraction_jobs (id, asset_kind, asset_id, status, error, attempts, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		id, kind, assetID, status, jobError, 1, createdAt, createdAt,
	).Error; err != nil {
		t.Fatalf("insert extraction job: %v", err)
	}
}

func mustListParadigms(t *testing.T, service *Service, ownerID uuid.UUID, filter ParadigmListFilter) []models.Paradigm {
	t.Helper()
	rows, err := service.ListParadigms(context.Background(), ownerID, filter)
	if err != nil {
		t.Fatalf("ListParadigms: %v", err)
	}
	return rows
}

func assertParadigmIDs(t *testing.T, rows []models.Paradigm, want ...uuid.UUID) {
	t.Helper()
	got := make(map[uuid.UUID]bool, len(rows))
	for _, row := range rows {
		got[row.ID] = true
	}
	if len(got) != len(want) {
		t.Fatalf("paradigm IDs count = %d, want %d; rows = %#v", len(got), len(want), rows)
	}
	for _, id := range want {
		if !got[id] {
			t.Fatalf("paradigm IDs missing %s; rows = %#v", id, rows)
		}
	}
}
