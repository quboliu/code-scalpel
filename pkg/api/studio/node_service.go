package studio

import (
	"encoding/json"
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// defaultDraftName is used when a draft is created without an explicit name.
const defaultDraftName = "未命名"

// maxTreeDepth guards the ancestor walk against cycles in pre-existing data.
const maxTreeDepth = 1024

var (
	// ErrNodeNotFound is returned when a node is not owned by / visible to the caller.
	ErrNodeNotFound = errors.New("studio node not found")
	// ErrInvalidParent is returned when the target parent is missing, not owned,
	// or not a folder.
	ErrInvalidParent = errors.New("invalid parent: must be an owned folder")
	// ErrCycle is returned when a reparent would make a node its own ancestor.
	ErrCycle = errors.New("reparent would create a cycle")
	// ErrFolderNotEmpty is returned when deleting a folder that still has children.
	ErrFolderNotEmpty = errors.New("folder is not empty")
	// ErrEngineRequired is returned when a diagram draft is requested without an engine.
	ErrEngineRequired = errors.New("engine is required for diagram drafts")
	// ErrInvalidNodeID is returned when a path/body uuid cannot be parsed.
	ErrInvalidNodeID = errors.New("invalid node id")
)

// DocumentDrafter creates and deletes the underlying Document for a document
// node, reusing the doccollection service (no duplicated creation SQL).
type DocumentDrafter interface {
	// CreateDraftDocument creates a private, empty-markdown document in the
	// caller's default collection and returns its id.
	CreateDraftDocument(userID uuid.UUID, name string) (uuid.UUID, error)
	DeleteDocument(userID, documentID uuid.UUID) error
}

// DiagramDrafter creates and deletes the underlying DiagramSet for a diagram
// node, reusing the diagramset service.
type DiagramDrafter interface {
	// CreateDraftDiagram creates a private, empty-source diagram_set with the
	// given engine and returns its id.
	CreateDraftDiagram(userID uuid.UUID, name, engine string) (uuid.UUID, error)
	DeleteDiagram(userID, diagramID uuid.UUID) error
}

// NodeService owns the Studio workspace tree (studio_nodes) and orchestrates
// draft creation/deletion through the document/diagram services.
type NodeService struct {
	db        *gorm.DB
	documents DocumentDrafter
	diagrams  DiagramDrafter
}

// NewNodeService builds the Studio tree service.
func NewNodeService(db *gorm.DB, documents DocumentDrafter, diagrams DiagramDrafter) *NodeService {
	return &NodeService{db: db, documents: documents, diagrams: diagrams}
}

// ListNodes returns every node owned by the caller as a flat list; the client
// rebuilds the tree from parent_id.
func (s *NodeService) ListNodes(userID uuid.UUID) ([]models.StudioNode, error) {
	var nodes []models.StudioNode
	if err := s.db.
		Where("owner_id = ?", userID).
		Order("sort_order ASC, created_at ASC").
		Find(&nodes).Error; err != nil {
		return nil, err
	}
	return nodes, nil
}

// CreateFolder creates a folder node, optionally under an owned parent folder.
func (s *NodeService) CreateFolder(userID uuid.UUID, req CreateFolderRequest) (*models.StudioNode, error) {
	parentID, err := s.resolveParentRef(userID, req.ParentID)
	if err != nil {
		return nil, err
	}

	node := models.StudioNode{
		OwnerID:  userID,
		ParentID: parentID,
		Kind:     models.StudioNodeKindFolder,
		Name:     strings.TrimSpace(req.Name),
	}
	if err := s.db.Create(&node).Error; err != nil {
		return nil, err
	}
	return &node, nil
}

// CreateDraft creates the underlying Document/DiagramSet draft AND its tree
// node. The two are kept consistent: if node creation fails after the draft is
// created, the draft is compensated (deleted) so no orphan remains.
func (s *NodeService) CreateDraft(userID uuid.UUID, req CreateDraftRequest) (*models.StudioNode, error) {
	parentID, err := s.resolveParentRef(userID, req.ParentID)
	if err != nil {
		return nil, err
	}

	name := strings.TrimSpace(req.Name)
	if name == "" {
		name = defaultDraftName
	}

	node := models.StudioNode{
		OwnerID:  userID,
		ParentID: parentID,
		Name:     name,
	}

	switch req.Kind {
	case models.StudioNodeKindDocument:
		refID, derr := s.documents.CreateDraftDocument(userID, name)
		if derr != nil {
			return nil, derr
		}
		node.Kind = models.StudioNodeKindDocument
		node.RefID = &refID
		if err := s.db.Create(&node).Error; err != nil {
			// Compensate: the draft document is orphaned without its node.
			_ = s.documents.DeleteDocument(userID, refID)
			return nil, err
		}
	case models.StudioNodeKindDiagram:
		engine := strings.TrimSpace(req.Engine)
		if engine == "" {
			return nil, ErrEngineRequired
		}
		refID, derr := s.diagrams.CreateDraftDiagram(userID, name, engine)
		if derr != nil {
			return nil, derr
		}
		node.Kind = models.StudioNodeKindDiagram
		node.RefID = &refID
		node.Engine = engine
		if err := s.db.Create(&node).Error; err != nil {
			_ = s.diagrams.DeleteDiagram(userID, refID)
			return nil, err
		}
	default:
		return nil, ErrInvalidParent // unreachable: kind is validated by binding
	}

	return &node, nil
}

// UpdateNode renames and/or reparents an owned node.
func (s *NodeService) UpdateNode(userID, nodeID uuid.UUID, req UpdateNodeRequest) (*models.StudioNode, error) {
	node, err := s.findOwnedNode(userID, nodeID)
	if err != nil {
		return nil, err
	}

	updates := map[string]any{}
	if req.Name != nil {
		updates["name"] = strings.TrimSpace(*req.Name)
	}

	if req.parentProvided() {
		newParent, perr := s.parseReparentTarget(req.ParentID)
		if perr != nil {
			return nil, perr
		}
		if newParent != nil {
			if err := s.validateReparent(userID, node.ID, *newParent); err != nil {
				return nil, err
			}
		}
		updates["parent_id"] = newParent
	}

	if len(updates) > 0 {
		if err := s.db.Model(&models.StudioNode{}).
			Where("id = ? AND owner_id = ?", node.ID, userID).
			Updates(updates).Error; err != nil {
			return nil, err
		}
	}

	return s.findOwnedNode(userID, node.ID)
}

// DeleteNode removes a node. Folders must be empty (409 otherwise). When
// deleteRef is true and the node references a draft, the underlying
// Document/DiagramSet is deleted too.
func (s *NodeService) DeleteNode(userID, nodeID uuid.UUID, deleteRef bool) error {
	node, err := s.findOwnedNode(userID, nodeID)
	if err != nil {
		return err
	}

	if node.Kind == models.StudioNodeKindFolder {
		var childCount int64
		if err := s.db.Model(&models.StudioNode{}).
			Where("owner_id = ? AND parent_id = ?", userID, node.ID).
			Count(&childCount).Error; err != nil {
			return err
		}
		if childCount > 0 {
			return ErrFolderNotEmpty
		}
	} else if deleteRef && node.RefID != nil {
		// Delete the underlying draft first; if that fails the node stays so the
		// reference is not left dangling.
		switch node.Kind {
		case models.StudioNodeKindDocument:
			if err := s.documents.DeleteDocument(userID, *node.RefID); err != nil {
				return err
			}
		case models.StudioNodeKindDiagram:
			if err := s.diagrams.DeleteDiagram(userID, *node.RefID); err != nil {
				return err
			}
		}
	}

	res := s.db.Where("id = ? AND owner_id = ?", node.ID, userID).Delete(&models.StudioNode{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNodeNotFound
	}
	return nil
}

// resolveParentRef validates an optional parent id from a create request and
// returns the parsed pointer (nil = root).
func (s *NodeService) resolveParentRef(userID uuid.UUID, raw *string) (*uuid.UUID, error) {
	if raw == nil || strings.TrimSpace(*raw) == "" {
		return nil, nil
	}
	parsed, err := uuid.Parse(strings.TrimSpace(*raw))
	if err != nil {
		return nil, ErrInvalidParent
	}
	if err := s.requireOwnedFolder(userID, parsed); err != nil {
		return nil, err
	}
	return &parsed, nil
}

// parseReparentTarget decodes the PATCH parent_id field (already known to be
// present): JSON null → root (nil), a uuid string → that folder.
func (s *NodeService) parseReparentTarget(raw json.RawMessage) (*uuid.UUID, error) {
	var ptr *string
	if err := json.Unmarshal(raw, &ptr); err != nil {
		return nil, ErrInvalidParent
	}
	if ptr == nil || strings.TrimSpace(*ptr) == "" {
		return nil, nil
	}
	parsed, err := uuid.Parse(strings.TrimSpace(*ptr))
	if err != nil {
		return nil, ErrInvalidParent
	}
	return &parsed, nil
}

// validateReparent ensures the target is an owned folder and that moving nodeID
// under it would not create a cycle.
func (s *NodeService) validateReparent(userID, nodeID, target uuid.UUID) error {
	if target == nodeID {
		return ErrCycle
	}
	if err := s.requireOwnedFolder(userID, target); err != nil {
		return err
	}
	// Walk up from target to the root; if nodeID appears in the chain, target is
	// a descendant of nodeID and reparenting would form a cycle.
	current := &target
	for i := 0; current != nil && i < maxTreeDepth; i++ {
		if *current == nodeID {
			return ErrCycle
		}
		var parent models.StudioNode
		if err := s.db.Select("parent_id").
			Where("id = ? AND owner_id = ?", *current, userID).
			First(&parent).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil
			}
			return err
		}
		current = parent.ParentID
	}
	return nil
}

// requireOwnedFolder validates that id is a folder owned by userID.
func (s *NodeService) requireOwnedFolder(userID, id uuid.UUID) error {
	var parent models.StudioNode
	if err := s.db.Where("id = ? AND owner_id = ?", id, userID).First(&parent).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrInvalidParent
		}
		return err
	}
	if parent.Kind != models.StudioNodeKindFolder {
		return ErrInvalidParent
	}
	return nil
}

func (s *NodeService) findOwnedNode(userID, nodeID uuid.UUID) (*models.StudioNode, error) {
	var node models.StudioNode
	if err := s.db.Where("id = ? AND owner_id = ?", nodeID, userID).First(&node).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNodeNotFound
		}
		return nil, err
	}
	return &node, nil
}
