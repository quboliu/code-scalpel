package doccreation

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type fakeSpacePublisher struct {
	projectID uuid.UUID
	userID    uuid.UUID
	req       PublishGeneratedMarkdownRequest
	item      *models.ProjectSpaceItem
	revision  *models.ProjectSpaceRevision
	err       error
}

func (f *fakeSpacePublisher) PublishGeneratedMarkdown(_ context.Context, projectID, userID uuid.UUID, req PublishGeneratedMarkdownRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	f.projectID = projectID
	f.userID = userID
	f.req = req
	if f.err != nil {
		return nil, nil, f.err
	}
	return f.item, f.revision, nil
}

func TestPublishDraftToSpaceUsesRevisionProvenance(t *testing.T) {
	db := newDocCreationTestDB(t)
	projectID := uuid.New()
	spaceItem := &models.ProjectSpaceItem{
		ID:         uuid.New(),
		ProjectID:  projectID,
		Path:       "docs/published.md",
		Name:       "published.md",
		ItemType:   models.SpaceItemTypeFile,
		FileKind:   models.SpaceFileKindMarkdown,
		SourceKind: models.SpaceSourceGenerated,
	}
	spaceRevision := &models.ProjectSpaceRevision{
		ID:        uuid.New(),
		ItemID:    spaceItem.ID,
		ProjectID: projectID,
		VersionNo: 1,
	}
	publisher := &fakeSpacePublisher{item: spaceItem, revision: spaceRevision}
	svc := NewService(NewGormRepository(db)).WithSpacePublisher(publisher)
	fixture := seedDocCreationProposalFixture(t, db, "# Published\n\nBody", "{}", "# Preview")
	sessionID := uuid.New()
	if err := db.Model(&models.DocumentChangeProposal{}).
		Where("id = ?", fixture.ProposalID).
		Update("session_id", sessionID).Error; err != nil {
		t.Fatalf("attach proposal session: %v", err)
	}
	if err := db.Model(&models.DocumentRevision{}).
		Where("id = ?", fixture.BaseRevisionID).
		Updates(map[string]any{
			"proposal_id": fixture.ProposalID,
			"session_id":  sessionID,
		}).Error; err != nil {
		t.Fatalf("attach revision provenance: %v", err)
	}

	req := PublishDraftRequest{
		ProjectID:  projectID.String(),
		Path:       "docs/published.md",
		RevisionID: stringPtr(fixture.BaseRevisionID.String()),
		ProposalID: stringPtr(fixture.ProposalID.String()),
		Visibility: models.SpaceVisibilityProject,
		Overwrite:  true,
	}
	_, revision, item, _, err := svc.PublishDraftToSpace(context.Background(), fixture.UserID, fixture.DocumentID, req)
	if err != nil {
		t.Fatalf("PublishDraftToSpace: %v", err)
	}
	if revision.ID != fixture.BaseRevisionID {
		t.Fatalf("revision id = %s, want %s", revision.ID, fixture.BaseRevisionID)
	}
	if item.ID != spaceItem.ID {
		t.Fatalf("space item id = %s, want %s", item.ID, spaceItem.ID)
	}
	if publisher.projectID != projectID {
		t.Fatalf("project id = %s, want %s", publisher.projectID, projectID)
	}
	if publisher.req.Content != "# Published\n\nBody" {
		t.Fatalf("published content = %q", publisher.req.Content)
	}
	if publisher.req.SourceSessionID == nil || *publisher.req.SourceSessionID != sessionID {
		t.Fatalf("source session = %v, want %s", publisher.req.SourceSessionID, sessionID)
	}
	if publisher.req.Metadata["document_id"] != fixture.DocumentID.String() {
		t.Fatalf("metadata document_id = %v, want %s", publisher.req.Metadata["document_id"], fixture.DocumentID)
	}
	if publisher.req.Metadata["document_revision_id"] != fixture.BaseRevisionID.String() {
		t.Fatalf("metadata document_revision_id = %v, want %s", publisher.req.Metadata["document_revision_id"], fixture.BaseRevisionID)
	}
	if publisher.req.Metadata["proposal_id"] != fixture.ProposalID.String() {
		t.Fatalf("metadata proposal_id = %v, want %s", publisher.req.Metadata["proposal_id"], fixture.ProposalID)
	}
	if publisher.req.Metadata["agent_session_id"] != sessionID.String() {
		t.Fatalf("metadata agent_session_id = %v, want %s", publisher.req.Metadata["agent_session_id"], sessionID)
	}
}

func TestPublishDraftToSpaceRequiresPublisher(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	fixture := seedDocCreationProposalFixture(t, db, "# Published", "{}", "# Preview")

	_, _, _, _, err := svc.PublishDraftToSpace(context.Background(), fixture.UserID, fixture.DocumentID, PublishDraftRequest{
		ProjectID: uuid.NewString(),
	})
	if !errors.Is(err, ErrSpacePublishUnavailable) {
		t.Fatalf("PublishDraftToSpace error = %v, want ErrSpacePublishUnavailable", err)
	}
}
