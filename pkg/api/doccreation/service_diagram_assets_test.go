package doccreation

import (
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type fakeDiagramAssetPublisher struct {
	createReq  CreateDiagramAssetRequest
	versionReq CreateDiagramAssetVersionRequest
	userID     uuid.UUID
	diagram    *models.DiagramSet
	version    *models.DiagramSetVersion
	err        error
}

func (f *fakeDiagramAssetPublisher) CreateAIGeneratedDiagram(req CreateDiagramAssetRequest, userID uuid.UUID) (*models.DiagramSet, error) {
	f.createReq = req
	f.userID = userID
	if f.err != nil {
		return nil, f.err
	}
	if f.diagram != nil {
		return f.diagram, nil
	}
	id := uuid.New()
	return &models.DiagramSet{
		ID:         id,
		Name:       req.Name,
		Engine:     req.Engine,
		Source:     req.Source,
		SourceKind: models.DiagramSourceAIGenerated,
		OwnerID:    userID,
	}, nil
}

func (f *fakeDiagramAssetPublisher) CreateDiagramVersion(userID, diagramSetID uuid.UUID, req CreateDiagramAssetVersionRequest) (*models.DiagramSetVersion, error) {
	f.versionReq = req
	if f.err != nil {
		return nil, f.err
	}
	if f.version != nil {
		return f.version, nil
	}
	return &models.DiagramSetVersion{
		ID:           uuid.New(),
		DiagramSetID: diagramSetID,
		VersionNo:    1,
		Title:        req.Title,
		TemplateBody: req.TemplateBody,
		CreatedBy:    &userID,
	}, nil
}

func TestSaveProposalDiagramAssetUsesProposalDiagramBlock(t *testing.T) {
	db := newDocCreationTestDB(t)
	preview := "# Proposal\n\n## 图表草案\n\n### 服务调用流程\n\n<!-- workbench-doc-diagram: source-diagram -->\n```mermaid\nflowchart TD\nA-->B\n```\n"
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", preview)
	publisher := &fakeDiagramAssetPublisher{}
	svc := NewService(NewGormRepository(db)).WithDiagramAssetPublisher(publisher)

	proposal, diagram, version, block, err := svc.SaveProposalDiagramAsset(fixture.UserID, fixture.ProposalID, SaveProposalDiagramAssetRequest{
		DiagramIndex: 0,
		Name:         "保存后的流程图",
		Tags:         []string{"architecture"},
	})
	if err != nil {
		t.Fatalf("SaveProposalDiagramAsset: %v", err)
	}
	if proposal.ID != fixture.ProposalID {
		t.Fatalf("proposal id = %s, want %s", proposal.ID, fixture.ProposalID)
	}
	if block.Engine != "mermaid" || !strings.Contains(block.Source, "A-->B") || block.DiagramSetID != "source-diagram" {
		t.Fatalf("unexpected diagram block: %+v", block)
	}
	if publisher.createReq.Name != "保存后的流程图" || publisher.createReq.Engine != "mermaid" || !strings.Contains(publisher.createReq.Source, "A-->B") {
		t.Fatalf("unexpected create request: %+v", publisher.createReq)
	}
	if len(publisher.createReq.Tags) != 3 {
		t.Fatalf("expected default tags plus user tag, got %+v", publisher.createReq.Tags)
	}
	if diagram.SourceKind != models.DiagramSourceAIGenerated || diagram.OwnerID != fixture.UserID {
		t.Fatalf("diagram provenance = source_kind %s owner %v", diagram.SourceKind, diagram.OwnerID)
	}
	if version.TemplateBody != publisher.createReq.Source || publisher.versionReq.TemplateBody != publisher.createReq.Source {
		t.Fatalf("version body not sourced from proposal block")
	}
}

func TestToDiagramSetTagsPreservesDocCreationTags(t *testing.T) {
	tags := toDiagramSetTags([]DiagramAssetTagInput{
		{Tag: "workbench-doc", Weight: 1},
		{Tag: "architecture", Weight: 0.5},
	})

	if len(tags) != 2 {
		t.Fatalf("tags len = %d, want 2", len(tags))
	}
	if tags[0].Tag != "workbench-doc" || tags[0].Weight != 1 {
		t.Fatalf("first tag = %+v", tags[0])
	}
	if tags[1].Tag != "architecture" || tags[1].Weight != 0.5 {
		t.Fatalf("second tag = %+v", tags[1])
	}
}

func TestSaveProposalDiagramAssetRequiresPublisher(t *testing.T) {
	db := newDocCreationTestDB(t)
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "```mermaid\nflowchart TD\nA-->B\n```")
	svc := NewService(NewGormRepository(db))

	_, _, _, _, err := svc.SaveProposalDiagramAsset(fixture.UserID, fixture.ProposalID, SaveProposalDiagramAssetRequest{})
	if !errors.Is(err, ErrDiagramAssetUnavailable) {
		t.Fatalf("SaveProposalDiagramAsset err = %v, want ErrDiagramAssetUnavailable", err)
	}
}
