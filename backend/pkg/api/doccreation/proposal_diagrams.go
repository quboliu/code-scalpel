package doccreation

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type DiagramAssetTagInput struct {
	Tag    string
	Weight float32
}

type CreateDiagramAssetRequest struct {
	Name        string
	Engine      string
	Source      string
	Description string
	Tags        []DiagramAssetTagInput
}

type CreateDiagramAssetVersionRequest struct {
	Title        string
	TemplateBody string
	ContentJSON  json.RawMessage
	IsDefault    bool
}

type DiagramAssetPublisher interface {
	CreateAIGeneratedDiagram(req CreateDiagramAssetRequest, userID uuid.UUID) (*models.DiagramSet, error)
	CreateDiagramVersion(userID, diagramSetID uuid.UUID, req CreateDiagramAssetVersionRequest) (*models.DiagramSetVersion, error)
}

type proposalDiagramBlock struct {
	Index        int
	Title        string
	Engine       string
	Source       string
	DiagramSetID string
}

// SaveProposalDiagramAsset persists one fenced diagram block from a proposal
// into the Diagram Sets asset library while preserving proposal provenance.
func (s *Service) SaveProposalDiagramAsset(userID, proposalID uuid.UUID, req SaveProposalDiagramAssetRequest) (*models.DocumentChangeProposal, *models.DiagramSet, *models.DiagramSetVersion, proposalDiagramBlock, error) {
	if s.diagramAssetPublisher == nil {
		return nil, nil, nil, proposalDiagramBlock{}, ErrDiagramAssetUnavailable
	}
	if req.DiagramIndex < 0 {
		return nil, nil, nil, proposalDiagramBlock{}, ErrInvalidRequest
	}

	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return nil, nil, nil, proposalDiagramBlock{}, err
	}
	blocks := extractProposalDiagramBlocks(proposal.PreviewMarkdown)
	if req.DiagramIndex >= len(blocks) {
		return nil, nil, nil, proposalDiagramBlock{}, ErrDiagramBlockNotFound
	}
	block := blocks[req.DiagramIndex]
	name := strings.TrimSpace(req.Name)
	if name == "" {
		name = block.Title
	}
	if name == "" {
		name = "Workbench Doc 图表"
	}
	description := strings.TrimSpace(req.Description)
	if description == "" {
		description = fmt.Sprintf("从 Workbench Doc proposal %s 保存。", proposal.ID.String())
	}
	tags := diagramAssetTags(req.Tags)

	diagram, err := s.diagramAssetPublisher.CreateAIGeneratedDiagram(CreateDiagramAssetRequest{
		Name:        truncateString(name, 255),
		Engine:      block.Engine,
		Source:      block.Source,
		Description: truncateString(description, 2000),
		Tags:        tags,
	}, userID)
	if err != nil {
		return nil, nil, nil, proposalDiagramBlock{}, err
	}

	contentJSON := mustMarshalMap(map[string]any{
		"source":              "workbench_doc",
		"document_id":         proposal.DocumentID.String(),
		"proposal_id":         proposal.ID.String(),
		"source_diagram_set":  block.DiagramSetID,
		"proposal_created_at": proposal.CreatedAt.UTC().Format(time.RFC3339),
	})
	version, err := s.diagramAssetPublisher.CreateDiagramVersion(userID, diagram.ID, CreateDiagramAssetVersionRequest{
		Title:        truncateString(name, 255),
		TemplateBody: block.Source,
		ContentJSON:  json.RawMessage(contentJSON),
		IsDefault:    true,
	})
	if err != nil {
		return nil, nil, nil, proposalDiagramBlock{}, err
	}
	return proposal, diagram, version, block, nil
}

func extractProposalDiagramBlocks(markdown string) []proposalDiagramBlock {
	lines := splitMarkdownLines(markdown)
	blocks := make([]proposalDiagramBlock, 0)
	currentTitle := ""
	pendingDiagramSetID := ""
	for index := 0; index < len(lines); index++ {
		trimmed := strings.TrimSpace(lines[index])
		if heading, ok := markdownHeadingTitle(trimmed); ok {
			currentTitle = heading
			continue
		}
		if strings.HasPrefix(trimmed, "<!-- workbench-doc-diagram:") {
			pendingDiagramSetID = strings.TrimSpace(strings.TrimSuffix(strings.TrimPrefix(trimmed, "<!-- workbench-doc-diagram:"), "-->"))
			continue
		}
		if !strings.HasPrefix(trimmed, "```") {
			continue
		}
		engine := strings.TrimSpace(strings.TrimPrefix(trimmed, "```"))
		if fields := strings.Fields(engine); len(fields) > 0 {
			engine = fields[0]
		}
		engine = strings.ToLower(engine)
		if !allowedDiagramEngine(engine) {
			continue
		}
		start := index + 1
		end := start
		for end < len(lines) && !strings.HasPrefix(strings.TrimSpace(lines[end]), "```") {
			end++
		}
		if end >= len(lines) {
			break
		}
		source := strings.TrimSpace(strings.Join(lines[start:end], "\n"))
		if source != "" {
			blocks = append(blocks, proposalDiagramBlock{
				Index:        len(blocks),
				Title:        currentTitle,
				Engine:       engine,
				Source:       source,
				DiagramSetID: pendingDiagramSetID,
			})
		}
		pendingDiagramSetID = ""
		index = end
	}
	return blocks
}

func diagramAssetTags(raw []string) []DiagramAssetTagInput {
	values := append([]string{"workbench-doc", "ai-generated"}, raw...)
	seen := make(map[string]struct{}, len(values))
	tags := make([]DiagramAssetTagInput, 0, len(values))
	for _, value := range values {
		tag := strings.TrimSpace(value)
		if tag == "" {
			continue
		}
		if _, ok := seen[tag]; ok {
			continue
		}
		seen[tag] = struct{}{}
		tags = append(tags, DiagramAssetTagInput{Tag: tag, Weight: 1})
	}
	return tags
}
