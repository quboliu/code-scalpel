package codesetreverse

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	graphapi "github.com/quboliu/code-scalpel/backend/pkg/api/graph"
	paradigmapi "github.com/quboliu/code-scalpel/backend/pkg/api/paradigm"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
)

type gormProjectLoader struct{ db *gorm.DB }

func NewGormProjectLoader(db *gorm.DB) ProjectLoader { return gormProjectLoader{db: db} }

func (l gormProjectLoader) LoadProject(ctx context.Context, projectID uuid.UUID) (Project, error) {
	var row models.Project
	if l.db == nil {
		return Project{}, fmt.Errorf("codeset project loader database is not configured")
	}
	if err := l.db.WithContext(ctx).First(&row, "id = ?", projectID).Error; err != nil {
		return Project{}, err
	}
	return Project{ID: row.ID, OwnerID: row.OwnerID, Name: row.Name, Description: row.Description, Language: row.Language}, nil
}

type spaceReader struct{ inner *spaceapi.Service }

func NewSpaceReader(inner *spaceapi.Service) SpaceReader { return spaceReader{inner: inner} }

func (r spaceReader) ListFiles(ctx context.Context, projectID, ownerID uuid.UUID) ([]SourceFile, error) {
	if r.inner == nil {
		return nil, fmt.Errorf("codeset Space reader is not configured")
	}
	tree, err := r.inner.ListTree(ctx, projectID, ownerID)
	if err != nil {
		return nil, err
	}
	paths := make([]string, 0, tree.TotalFiles)
	var visit func(*spaceapi.SpaceNode)
	visit = func(node *spaceapi.SpaceNode) {
		for _, child := range node.Children {
			if child.Type == string(models.SpaceItemTypeFile) {
				paths = append(paths, child.Path)
			}
			visit(child)
		}
	}
	visit(&tree.Root)
	sort.Strings(paths)
	files := make([]SourceFile, 0, len(paths))
	for _, filePath := range paths {
		_, revision, err := r.inner.GetContent(ctx, projectID, ownerID, filePath)
		if err != nil {
			return nil, fmt.Errorf("read Space file %s: %w", filePath, err)
		}
		if revision != nil {
			files = append(files, SourceFile{Path: filePath, Content: revision.ContentText})
		}
	}
	return files, nil
}

type graphReader struct{ inner *graphapi.Service }

func NewGraphReader(inner *graphapi.Service) GraphFactReader { return graphReader{inner: inner} }

func (r graphReader) ListFacts(ctx context.Context, projectID, ownerID uuid.UUID) []SourceFile {
	if r.inner == nil {
		return nil
	}
	facts := make([]SourceFile, 0, 3)
	if insights, err := r.inner.GetProjectInsights(ctx, projectID, ownerID); err == nil {
		if raw, err := json.Marshal(insights); err == nil {
			facts = append(facts, SourceFile{Path: "图谱/接口与项目洞察", Content: string(raw)})
		}
	}
	if communities, err := r.inner.GetLayoutCommunities(ctx, projectID, ownerID); err == nil {
		if raw, err := json.Marshal(communities); err == nil {
			facts = append(facts, SourceFile{Path: "图谱/架构社区", Content: string(raw)})
		}
	}
	if catalog, err := r.inner.GetCatalogEntities(ctx, projectID, ownerID, "Struct", 1, 100, ""); err == nil {
		if raw, err := json.Marshal(catalog); err == nil {
			facts = append(facts, SourceFile{Path: "图谱/数据目录", Content: string(raw)})
		}
	}
	return facts
}

type paradigmWriter struct{ inner *paradigmapi.Service }

func NewParadigmWriter(inner *paradigmapi.Service) SystemParadigmWriter {
	return paradigmWriter{inner: inner}
}

func (w paradigmWriter) PersistSystemPipelineParadigm(ctx context.Context, input SystemParadigmInput) (*models.Paradigm, error) {
	if w.inner == nil {
		return nil, fmt.Errorf("codeset paradigm writer is not configured")
	}
	row, err := w.inner.PersistSystemPipelineParadigm(ctx, paradigmapi.SystemPipelineInput{
		OwnerID: input.OwnerID, AssetKind: models.ParadigmAssetKindCodeset, AssetID: input.AssetID,
		TargetKind: models.ParadigmTargetKindCodeset, Title: input.Title, Summary: input.Summary,
		BodyMarkdown: input.BodyMarkdown, Applicability: input.Applicability, SourceMeta: input.SourceMeta,
	})
	if errors.Is(err, paradigmapi.ErrSystemPipelineUserEdited) {
		return nil, ErrSkippedUserEdited
	}
	return row, err
}
