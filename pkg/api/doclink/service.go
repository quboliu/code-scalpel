package doclink

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	ErrTemplateNotFound = errors.New("template not found")
)

// Service handles bidirectional link business logic.
type Service struct {
	db *gorm.DB
}

// NewService creates a new doclink service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// ParsedLink is the service-layer representation of a link parsed from content.
type ParsedLink struct {
	TargetTemplateID uuid.UUID
	AnchorText       string
	ContextSnippet   string
	BlockIndex       int
}

// SyncResult reports what changed during a sync operation.
type SyncResult struct {
	Added   int
	Removed int
	Total   int
}

// SyncLinks replaces all outgoing links for a given source template+version with
// the provided set. It computes the diff internally: inserts new links, deletes
// links no longer present.
func (s *Service) SyncLinks(sourceTemplateID, sourceVersionID uuid.UUID, links []ParsedLink) (*SyncResult, error) {
	// Verify source template exists
	var count int64
	if err := s.db.Model(&models.Template{}).Where("id = ?", sourceTemplateID).Count(&count).Error; err != nil {
		return nil, err
	}
	if count == 0 {
		return nil, ErrTemplateNotFound
	}

	var result SyncResult
	err := s.db.Transaction(func(tx *gorm.DB) error {
		// Fetch existing links for this source version
		var existing []models.DocumentLink
		if err := tx.Where("source_template_id = ? AND source_version_id = ?",
			sourceTemplateID, sourceVersionID).Find(&existing).Error; err != nil {
			return err
		}

		// Build maps for diff
		type linkKey struct {
			TargetID   uuid.UUID
			BlockIndex int
		}
		existingMap := make(map[linkKey]models.DocumentLink, len(existing))
		for _, l := range existing {
			existingMap[linkKey{l.TargetTemplateID, l.BlockIndex}] = l
		}

		newMap := make(map[linkKey]ParsedLink, len(links))
		for _, l := range links {
			newMap[linkKey{l.TargetTemplateID, l.BlockIndex}] = l
		}

		// Delete links no longer present
		for key, existingLink := range existingMap {
			if _, found := newMap[key]; !found {
				if err := tx.Delete(&existingLink).Error; err != nil {
					return err
				}
				result.Removed++
			}
		}

		// Insert new links
		for key, newLink := range newMap {
			if _, found := existingMap[key]; !found {
				link := models.DocumentLink{
					SourceTemplateID: sourceTemplateID,
					SourceVersionID:  sourceVersionID,
					TargetTemplateID: newLink.TargetTemplateID,
					AnchorText:       newLink.AnchorText,
					ContextSnippet:   newLink.ContextSnippet,
					BlockIndex:       newLink.BlockIndex,
				}
				if err := tx.Create(&link).Error; err != nil {
					return err
				}
				result.Added++
			}
		}

		// Count total
		var total int64
		if err := tx.Model(&models.DocumentLink{}).
			Where("source_template_id = ? AND source_version_id = ?",
				sourceTemplateID, sourceVersionID).Count(&total).Error; err != nil {
			return err
		}
		result.Total = int(total)

		return nil
	})

	return &result, err
}

// GetOutgoingLinks returns all links going out from the given template (latest version).
func (s *Service) GetOutgoingLinks(templateID uuid.UUID) ([]models.DocumentLink, error) {
	var links []models.DocumentLink
	err := s.db.Where("source_template_id = ?", templateID).
		Order("block_index ASC").
		Find(&links).Error
	return links, err
}

// GetBacklinks returns all links pointing to the given template.
func (s *Service) GetBacklinks(templateID uuid.UUID) ([]models.DocumentLink, error) {
	var links []models.DocumentLink
	err := s.db.Where("target_template_id = ?", templateID).
		Order("created_at DESC").
		Find(&links).Error
	return links, err
}

// GetLinkGraph builds a graph of documents connected by links within the given
// depth from a center document.
func (s *Service) GetLinkGraph(centerID uuid.UUID, depth int) ([]GraphNode, []GraphEdge, error) {
	if depth < 1 {
		depth = 1
	}
	if depth > 3 {
		depth = 3
	}

	// Collect all connected template IDs via BFS
	visited := map[uuid.UUID]bool{centerID: true}
	frontier := []uuid.UUID{centerID}

	var allEdges []GraphEdge

	for d := 0; d < depth && len(frontier) > 0; d++ {
		var links []models.DocumentLink
		if err := s.db.Where("source_template_id IN ? OR target_template_id IN ?",
			frontier, frontier).Find(&links).Error; err != nil {
			return nil, nil, err
		}

		nextFrontier := []uuid.UUID{}
		for _, l := range links {
			allEdges = append(allEdges, GraphEdge{
				Source: l.SourceTemplateID.String(),
				Target: l.TargetTemplateID.String(),
			})
			for _, id := range []uuid.UUID{l.SourceTemplateID, l.TargetTemplateID} {
				if !visited[id] {
					visited[id] = true
					nextFrontier = append(nextFrontier, id)
				}
			}
		}
		frontier = nextFrontier
	}

	// Deduplicate edges
	edgeSet := map[string]GraphEdge{}
	for _, e := range allEdges {
		key := e.Source + "->" + e.Target
		edgeSet[key] = e
	}
	dedupEdges := make([]GraphEdge, 0, len(edgeSet))
	for _, e := range edgeSet {
		dedupEdges = append(dedupEdges, e)
	}

	// Fetch template info for all visited IDs
	ids := make([]uuid.UUID, 0, len(visited))
	for id := range visited {
		ids = append(ids, id)
	}
	var templates []models.Template
	if err := s.db.Where("id IN ?", ids).Find(&templates).Error; err != nil {
		return nil, nil, err
	}

	// Count links per template
	linkCounts := map[string]int{}
	for _, e := range dedupEdges {
		linkCounts[e.Source]++
		linkCounts[e.Target]++
	}

	nodes := make([]GraphNode, len(templates))
	for i, t := range templates {
		nodes[i] = GraphNode{
			ID:        t.ID.String(),
			Name:      t.Name,
			Slug:      t.Slug,
			LinkCount: linkCounts[t.ID.String()],
		}
	}

	return nodes, dedupEdges, nil
}

// GetLinkCounts returns outgoing and incoming link counts for a template.
func (s *Service) GetLinkCounts(templateID uuid.UUID) (outgoing int64, incoming int64, err error) {
	if err = s.db.Model(&models.DocumentLink{}).
		Where("source_template_id = ?", templateID).Count(&outgoing).Error; err != nil {
		return
	}
	err = s.db.Model(&models.DocumentLink{}).
		Where("target_template_id = ?", templateID).Count(&incoming).Error
	return
}

// SearchTemplates searches templates by name for the [[ search popup.
func (s *Service) SearchTemplates(query string, userID uuid.UUID, limit int) ([]models.Template, error) {
	if limit <= 0 || limit > 20 {
		limit = 10
	}
	var templates []models.Template
	err := s.db.Where("(visibility IN ? OR owner_id = ?) AND name ILIKE ?",
		[]string{"system", "public"}, userID, "%"+query+"%").
		Order("updated_at DESC").
		Limit(limit).
		Find(&templates).Error
	return templates, err
}
