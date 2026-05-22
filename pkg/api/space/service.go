package space

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const maxInlineSpaceBytes = 1024 * 1024

var (
	ErrProjectNotFound    = errors.New("project not found")
	ErrNotAuthorized      = errors.New("not authorized to access this project")
	ErrInvalidPath        = errors.New("invalid space path")
	ErrItemNotFound       = errors.New("space item not found")
	ErrItemAlreadyExists  = errors.New("space item already exists")
	ErrRevisionConflict   = errors.New("space revision conflict")
	ErrUnsupportedContent = errors.New("unsupported content")
)

type Service struct {
	db *gorm.DB
}

func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

func (s *Service) ListTree(ctx context.Context, projectID, userID uuid.UUID) (*SpaceTreeResponse, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, false); err != nil {
		return nil, err
	}
	var items []models.ProjectSpaceItem
	if err := s.db.WithContext(ctx).
		Where("project_id = ? AND (visibility = ? OR owner_id = ?)", projectID, models.SpaceVisibilityProject, userID).
		Order("path ASC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	return buildTree(items), nil
}

func (s *Service) CreateItem(ctx context.Context, projectID, userID uuid.UUID, req CreateItemRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	project, err := s.authorizeProject(ctx, projectID, userID, true)
	if err != nil {
		return nil, nil, err
	}
	cleanPath, err := cleanSpacePath(req.Path)
	if err != nil {
		return nil, nil, err
	}
	itemType := req.ItemType
	if itemType == "" {
		itemType = models.SpaceItemTypeFile
	}
	if itemType != models.SpaceItemTypeFile && itemType != models.SpaceItemTypeDirectory {
		return nil, nil, ErrUnsupportedContent
	}
	visibility := req.Visibility
	if visibility == "" {
		visibility = models.SpaceVisibilityProject
	}
	if visibility != models.SpaceVisibilityProject && visibility != models.SpaceVisibilityPrivate {
		return nil, nil, ErrUnsupportedContent
	}
	kind, mime, ext := inferFileKind(cleanPath, itemType)
	now := time.Now()

	var item models.ProjectSpaceItem
	var rev *models.ProjectSpaceRevision
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.ensureParentDirs(ctx, tx, project, userID, cleanPath, visibility); err != nil {
			return err
		}
		parentID, err := s.findParentID(ctx, tx, projectID, cleanPath)
		if err != nil {
			return err
		}
		var duplicate int64
		if err := tx.Model(&models.ProjectSpaceItem{}).Where("project_id = ? AND path = ?", projectID, cleanPath).Count(&duplicate).Error; err != nil {
			return err
		}
		if duplicate > 0 {
			return ErrItemAlreadyExists
		}
		item = models.ProjectSpaceItem{
			ProjectID:      projectID,
			OwnerID:        project.OwnerID,
			ParentID:       parentID,
			Path:           cleanPath,
			Name:           path.Base(cleanPath),
			ItemType:       itemType,
			FileKind:       kind,
			MimeType:       mime,
			Extension:      ext,
			StorageBackend: models.SpaceStorageInline,
			SourceKind:     models.SpaceSourceManual,
			Visibility:     visibility,
			Metadata:       "{}",
			CreatedBy:      userID,
			UpdatedBy:      userID,
			CreatedAt:      now,
			UpdatedAt:      now,
		}
		if err := tx.Create(&item).Error; err != nil {
			return err
		}
		if itemType == models.SpaceItemTypeFile {
			created, err := s.createRevision(ctx, tx, &item, userID, req.Content, req.ChangeSummary)
			if err != nil {
				return err
			}
			rev = created
		}
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return &item, rev, nil
}

func (s *Service) GetContent(ctx context.Context, projectID, userID uuid.UUID, filePath string) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, false); err != nil {
		return nil, nil, err
	}
	cleanPath, err := cleanSpacePath(filePath)
	if err != nil {
		return nil, nil, err
	}
	item, err := s.findItemByPath(ctx, projectID, userID, cleanPath, false)
	if err != nil {
		return nil, nil, err
	}
	if item.ItemType != models.SpaceItemTypeFile {
		return nil, nil, ErrItemNotFound
	}
	if item.CurrentRevisionID == nil {
		return item, nil, nil
	}
	var rev models.ProjectSpaceRevision
	if err := s.db.WithContext(ctx).First(&rev, "id = ?", *item.CurrentRevisionID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return item, nil, nil
		}
		return nil, nil, err
	}
	return item, &rev, nil
}

func (s *Service) UpdateContent(ctx context.Context, projectID, userID uuid.UUID, filePath string, req UpdateContentRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, true); err != nil {
		return nil, nil, err
	}
	cleanPath, err := cleanSpacePath(filePath)
	if err != nil {
		return nil, nil, err
	}
	var item *models.ProjectSpaceItem
	var rev *models.ProjectSpaceRevision
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var row models.ProjectSpaceItem
		if err := tx.Where("project_id = ? AND path = ?", projectID, cleanPath).First(&row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrItemNotFound
			}
			return err
		}
		if row.OwnerID != userID {
			return ErrNotAuthorized
		}
		if row.ItemType != models.SpaceItemTypeFile {
			return ErrItemNotFound
		}
		if req.BaseRevisionID != nil {
			baseID, err := uuid.Parse(*req.BaseRevisionID)
			if err != nil {
				return ErrRevisionConflict
			}
			if row.CurrentRevisionID == nil || *row.CurrentRevisionID != baseID {
				return ErrRevisionConflict
			}
		}
		created, err := s.createRevision(ctx, tx, &row, userID, req.Content, req.ChangeSummary)
		if err != nil {
			return err
		}
		item = &row
		rev = created
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return item, rev, nil
}

func (s *Service) ListRevisions(ctx context.Context, projectID, userID, itemID uuid.UUID) ([]models.ProjectSpaceRevision, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, false); err != nil {
		return nil, err
	}
	var item models.ProjectSpaceItem
	if err := s.db.WithContext(ctx).
		Where("id = ? AND project_id = ? AND (visibility = ? OR owner_id = ?)", itemID, projectID, models.SpaceVisibilityProject, userID).
		First(&item).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrItemNotFound
		}
		return nil, err
	}
	var revs []models.ProjectSpaceRevision
	err := s.db.WithContext(ctx).Where("item_id = ?", item.ID).Order("version_no DESC").Find(&revs).Error
	return revs, err
}

func (s *Service) GetProfileStatus(ctx context.Context, projectID, userID uuid.UUID) (*models.ProjectSpaceProfileGroup, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, false); err != nil {
		return nil, err
	}
	var group models.ProjectSpaceProfileGroup
	err := s.db.WithContext(ctx).
		Where("project_id = ? AND profile_role = ?", projectID, models.SpaceProfileRoleProject).
		First(&group).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &group, err
}

func (s *Service) GetProfileCard(ctx context.Context, projectID, userID uuid.UUID, lang string) (*models.ProjectSpaceProfileGroup, *models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	group, err := s.GetProfileStatus(ctx, projectID, userID)
	if err != nil {
		return nil, nil, nil, err
	}
	paths := []string{"profile-card.md", "profile-card.en.md"}
	if lang == "en" {
		paths = []string{"profile-card.en.md", "profile-card.md"}
	}
	for _, p := range paths {
		item, rev, err := s.GetContent(ctx, projectID, userID, p)
		if err == nil {
			return group, item, rev, nil
		}
		if !errors.Is(err, ErrItemNotFound) {
			return group, nil, nil, err
		}
	}
	return group, nil, nil, nil
}

func (s *Service) authorizeProject(ctx context.Context, projectID, userID uuid.UUID, write bool) (*models.Project, error) {
	var project models.Project
	if err := s.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}
	if write {
		if project.OwnerID != userID {
			return nil, ErrNotAuthorized
		}
		return &project, nil
	}
	if project.OwnerID != userID && project.Visibility != models.VisibilityPublic {
		return nil, ErrNotAuthorized
	}
	return &project, nil
}

func (s *Service) createRevision(ctx context.Context, tx *gorm.DB, item *models.ProjectSpaceItem, userID uuid.UUID, content string, summary string) (*models.ProjectSpaceRevision, error) {
	if !utf8.ValidString(content) {
		return nil, ErrUnsupportedContent
	}
	if len([]byte(content)) > maxInlineSpaceBytes {
		return nil, ErrUnsupportedContent
	}
	var maxVersion int
	if err := tx.WithContext(ctx).Model(&models.ProjectSpaceRevision{}).
		Where("item_id = ?", item.ID).
		Select("COALESCE(MAX(version_no), 0)").
		Scan(&maxVersion).Error; err != nil {
		return nil, err
	}
	sum := sha256.Sum256([]byte(content))
	rev := models.ProjectSpaceRevision{
		ItemID:         item.ID,
		ProjectID:      item.ProjectID,
		VersionNo:      maxVersion + 1,
		ContentText:    content,
		ContentMeta:    "{}",
		SizeBytes:      int64(len([]byte(content))),
		ChecksumSHA256: hex.EncodeToString(sum[:]),
		Encoding:       "utf-8",
		ChangeSummary:  summary,
		CreatedBy:      userID,
	}
	if rev.ChangeSummary == "" {
		rev.ChangeSummary = "更新 Space 文件"
	}
	if err := tx.WithContext(ctx).Create(&rev).Error; err != nil {
		return nil, err
	}
	now := time.Now()
	if err := tx.WithContext(ctx).Model(item).Updates(map[string]any{
		"current_revision_id": rev.ID,
		"updated_by":          userID,
		"updated_at":          now,
		"storage_backend":     models.SpaceStorageInline,
	}).Error; err != nil {
		return nil, err
	}
	item.CurrentRevisionID = &rev.ID
	item.UpdatedBy = userID
	item.UpdatedAt = now
	return &rev, nil
}

func (s *Service) findItemByPath(ctx context.Context, projectID, userID uuid.UUID, cleanPath string, write bool) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	query := s.db.WithContext(ctx).Where("project_id = ? AND path = ?", projectID, cleanPath)
	if !write {
		query = query.Where("visibility = ? OR owner_id = ?", models.SpaceVisibilityProject, userID)
	}
	if err := query.First(&item).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrItemNotFound
		}
		return nil, err
	}
	if write && item.OwnerID != userID {
		return nil, ErrNotAuthorized
	}
	return &item, nil
}

func (s *Service) ensureParentDirs(ctx context.Context, tx *gorm.DB, project *models.Project, userID uuid.UUID, itemPath string, visibility string) error {
	dir := path.Dir(itemPath)
	if dir == "." || dir == "/" {
		return nil
	}
	parts := strings.Split(dir, "/")
	current := ""
	for _, part := range parts {
		if part == "" {
			continue
		}
		if current == "" {
			current = part
		} else {
			current += "/" + part
		}
		var existing models.ProjectSpaceItem
		err := tx.WithContext(ctx).Where("project_id = ? AND path = ?", project.ID, current).First(&existing).Error
		if err == nil {
			if existing.ItemType != models.SpaceItemTypeDirectory {
				return ErrInvalidPath
			}
			continue
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		parentID, err := s.findParentID(ctx, tx, project.ID, current)
		if err != nil {
			return err
		}
		dirItem := models.ProjectSpaceItem{
			ProjectID:      project.ID,
			OwnerID:        project.OwnerID,
			ParentID:       parentID,
			Path:           current,
			Name:           path.Base(current),
			ItemType:       models.SpaceItemTypeDirectory,
			FileKind:       models.SpaceFileKindUnknown,
			StorageBackend: models.SpaceStorageInline,
			SourceKind:     models.SpaceSourceSystem,
			Visibility:     visibility,
			Metadata:       "{}",
			CreatedBy:      userID,
			UpdatedBy:      userID,
		}
		if err := tx.WithContext(ctx).Create(&dirItem).Error; err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) findParentID(ctx context.Context, tx *gorm.DB, projectID uuid.UUID, itemPath string) (*uuid.UUID, error) {
	dir := path.Dir(itemPath)
	if dir == "." || dir == "/" {
		return nil, nil
	}
	var parent models.ProjectSpaceItem
	if err := tx.WithContext(ctx).Where("project_id = ? AND path = ?", projectID, dir).First(&parent).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &parent.ID, nil
}

func cleanSpacePath(input string) (string, error) {
	trimmed := strings.TrimSpace(input)
	if trimmed == "" || strings.HasPrefix(trimmed, "/") || strings.Contains(trimmed, "\\") {
		return "", ErrInvalidPath
	}
	parts := strings.Split(trimmed, "/")
	for _, part := range parts {
		if part == "" || part == "." || part == ".." {
			return "", ErrInvalidPath
		}
		for _, r := range part {
			if unicode.IsControl(r) {
				return "", ErrInvalidPath
			}
		}
	}
	cleaned := path.Clean(strings.Join(parts, "/"))
	if cleaned == "." || strings.HasPrefix(cleaned, "../") || cleaned == ".." {
		return "", ErrInvalidPath
	}
	return cleaned, nil
}

func inferFileKind(filePath string, itemType string) (kind, mime, ext string) {
	if itemType == models.SpaceItemTypeDirectory {
		return models.SpaceFileKindUnknown, "", ""
	}
	ext = strings.ToLower(filepath.Ext(filePath))
	switch ext {
	case ".md", ".markdown":
		return models.SpaceFileKindMarkdown, "text/markdown; charset=utf-8", ext
	case ".csv":
		return models.SpaceFileKindCSV, "text/csv; charset=utf-8", ext
	case ".dot", ".gv":
		return models.SpaceFileKindGraphviz, "text/vnd.graphviz; charset=utf-8", ext
	case ".png":
		return models.SpaceFileKindImage, "image/png", ext
	case ".jpg", ".jpeg":
		return models.SpaceFileKindImage, "image/jpeg", ext
	case ".svg":
		return models.SpaceFileKindSVG, "image/svg+xml", ext
	default:
		return models.SpaceFileKindUnknown, "text/plain; charset=utf-8", ext
	}
}

func buildTree(items []models.ProjectSpaceItem) *SpaceTreeResponse {
	root := SpaceNode{Name: "space", Path: "", Type: models.SpaceItemTypeDirectory}
	nodes := map[string]*SpaceNode{"": &root}
	totalFiles, totalDirs := 0, 0
	for i := range items {
		item := items[i]
		node := &SpaceNode{
			ID:       item.ID.String(),
			Name:     item.Name,
			Path:     item.Path,
			Type:     item.ItemType,
			FileKind: item.FileKind,
			Locale:   item.Locale,
		}
		if item.ItemType == models.SpaceItemTypeFile {
			totalFiles++
		} else {
			totalDirs++
		}
		nodes[item.Path] = node
	}
	keys := make([]string, 0, len(nodes))
	for key := range nodes {
		if key != "" {
			keys = append(keys, key)
		}
	}
	sort.Strings(keys)
	for _, key := range keys {
		node := nodes[key]
		parentPath := path.Dir(key)
		if parentPath == "." || parentPath == "/" {
			parentPath = ""
		}
		parent, ok := nodes[parentPath]
		if !ok {
			parent = &root
		}
		parent.Children = append(parent.Children, *node)
	}
	sortChildren(&root)
	return &SpaceTreeResponse{Root: root, TotalFiles: totalFiles, TotalDirs: totalDirs}
}

func sortChildren(node *SpaceNode) {
	sort.SliceStable(node.Children, func(i, j int) bool {
		if node.Children[i].Type != node.Children[j].Type {
			return node.Children[i].Type == models.SpaceItemTypeDirectory
		}
		return node.Children[i].Name < node.Children[j].Name
	})
	for i := range node.Children {
		sortChildren(&node.Children[i])
	}
}

func countLines(content string) int {
	if content == "" {
		return 0
	}
	return strings.Count(content, "\n") + 1
}
