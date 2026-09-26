package diagramset

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"github.com/pgvector/pgvector-go"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmextraction"
)

// Sentinel errors returned by the service layer.
var (
	ErrNotFound = errors.New("diagram set not found")
	// ErrBuiltinReadOnly is returned when an attempt is made to mutate a
	// source_kind='builtin' DiagramSet (Update / Delete / CreateVersion).
	// 03-design.md §1 归一化规则 #5 "builtin 不可编辑"在 service 层的强制点。
	// (task 202605190202)
	ErrBuiltinReadOnly   = errors.New("builtin diagram is read-only")
	ErrVersionConflict   = errors.New("diagram version conflict")
	ErrForkAlreadyExists = errors.New("diagram set fork already exists")
)

// ListFilter holds the supported list / search filters at the SQL layer.
type ListFilter struct {
	Engine     string
	Tags       []string // AND semantics: diagram must carry every listed tag
	Query      string   // matched against name / description with ILIKE
	SourceKind string   // optional: "builtin" / "user" / "ai_generated"
	// Scope selects the visibility window. "public" restricts to the public
	// library (visibility='public') and excludes the caller's own private
	// drafts; any other value keeps the default visible scope (public OR the
	// caller's own). The public scope backs the read-only /diagram-sets library
	// page; the draw-library modal and other callers leave Scope empty.
	Scope    string
	Page     int
	PageSize int
}

// StudioListFilter holds the owner-scoped filters needed by Studio.
// Unlike ListFilter, this is not a public-library visible scope: callers get
// only their own non-builtin diagrams.
type StudioListFilter struct {
	Query  string
	Status string // "draft" / "published" / "all"; invalid values are ignored by this layer
	// IDs, when non-nil, restricts results to this id set (Studio label filter).
	// A non-nil empty slice means "no candidates" → empty result.
	IDs []uuid.UUID
}

// Service holds DB-coupled CRUD + search logic for Diagram Sets.
//
// Optional wires (set via WithIndexer / WithEmbedder) light up:
//   - auto-enqueue on Create / Update / Reindex (via *diagramsets.Queue)
//   - pgvector cosine path in Search (via diagramsets.EmbedProvider)
//
// When unset, the service degrades gracefully: Reindex returns a placeholder
// and Search falls back to its SQL heuristic ranking.
type Service struct {
	repo                       Repository
	queue                      *diagramsets.Queue
	embedder                   diagramsets.EmbedProvider
	embModel                   string
	thumbStore                 ThumbnailObjectStore
	logger                     *slog.Logger
	paradigmExtractionEnqueuer paradigmextraction.Enqueuer
}

// NewService returns a service bound to the given Repository. Call WithIndexer
// / WithEmbedder on the result to enable background indexing and vector search.
func NewService(repo Repository) *Service {
	return &Service{repo: repo, logger: slog.Default()}
}

// WithIndexer attaches a queue so Create / Update / Reindex enqueue work for
// the background runner. Returns the receiver so calls can chain.
func (s *Service) WithIndexer(q *diagramsets.Queue) *Service {
	s.queue = q
	return s
}

// WithParadigmExtractionEnqueuer wires the best-effort system-paradigm
// extraction hook used by eligible diagram content-save paths.
func (s *Service) WithParadigmExtractionEnqueuer(enqueuer paradigmextraction.Enqueuer) *Service {
	s.paradigmExtractionEnqueuer = enqueuer
	return s
}

// WithEmbedder attaches an embedding provider + model id for the pgvector
// cosine path in Search. model is recorded in diagram_embeddings.model so
// vectors written by a different model are filtered out.
func (s *Service) WithEmbedder(p diagramsets.EmbedProvider, model string) *Service {
	s.embedder = p
	s.embModel = model
	return s
}

// WithThumbnailStore attaches the object store so Delete can cascade-remove a
// diagram's pre-rendered thumbnail object (task 202605210841). Optional: when
// unset, Delete simply leaves the thumbnail object as a harmless orphan.
func (s *Service) WithThumbnailStore(store ThumbnailObjectStore) *Service {
	s.thumbStore = store
	return s
}

// WithLogger overrides the default slog handler.
func (s *Service) WithLogger(l *slog.Logger) *Service {
	if l != nil {
		s.logger = l
	}
	return s
}

func isDiagramOwner(row *models.DiagramSet, userID uuid.UUID) bool {
	return authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(row.OwnerID))
}

func canReadAllDiagramVersions(row *models.DiagramSet, userID uuid.UUID) bool {
	return row.SourceKind == models.DiagramSourceBuiltin || isDiagramOwner(row, userID)
}

// CanEditDiagram reports whether userID may mutate the diagram (owner of a
// non-builtin set). Builtins are read-only for everyone. Used by the Get
// handler to set DiagramSetResponse.CanEdit so the read-only public detail
// page can hide save/edit affordances for non-owners.
func CanEditDiagram(row *models.DiagramSet, userID uuid.UUID) bool {
	return row.SourceKind != models.DiagramSourceBuiltin && isDiagramOwner(row, userID)
}

func (s *Service) getMutableDiagramSet(userID, id uuid.UUID, op string) (*models.DiagramSet, error) {
	row, err := s.repo.FindByID(context.Background(), id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	if row.SourceKind == models.DiagramSourceBuiltin {
		s.logger.Warn("attempted to mutate builtin diagram", "op", op, "id", id)
		return nil, ErrBuiltinReadOnly
	}
	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(row.OwnerID)) {
		return nil, ErrNotFound
	}
	return row, nil
}

// List returns a page of diagram sets matching the filter.
func (s *Service) List(userID uuid.UUID, filter ListFilter) ([]models.DiagramSet, int64, error) {
	if filter.Page < 1 {
		filter.Page = 1
	}
	if filter.PageSize < 1 {
		filter.PageSize = 30
	}
	// 上限 500：管理页 /diagram-sets 一次拉全 builtin 库（现 ~150 条），预留 3× 增长。
	// 客户端正常分页（modal / 普通调用）继续传 60 / 30，不受影响。
	if filter.PageSize > 500 {
		filter.PageSize = 500
	}

	rows, total, err := s.repo.ListDiagramSets(context.Background(), userID, filter)
	if err != nil {
		return nil, 0, err
	}
	rows, err = s.applyPublishedSnapshotsForViewer(userID, rows)
	if err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// ListOwnedForStudio returns the caller's own non-builtin diagrams for the
// Studio aggregate view. It deliberately uses Own rather than Visible:
// Studio is "my creations", not the public library, so builtin templates and
// other users' published diagrams must stay out.
func (s *Service) ListOwnedForStudio(userID uuid.UUID, filter StudioListFilter) ([]models.DiagramSet, error) {
	// Label filter: nil = no restriction; empty = no candidates → empty result.
	if filter.IDs != nil && len(filter.IDs) == 0 {
		return []models.DiagramSet{}, nil
	}

	rows, err := s.repo.ListOwnedDiagramSetsForStudio(context.Background(), userID, filter)
	if err != nil {
		return nil, err
	}
	rows, err = s.applyPublishedSnapshotsForViewer(userID, rows)
	if err != nil {
		return nil, err
	}
	return rows, nil
}

// Get returns one diagram by id with its tags preloaded.
func (s *Service) Get(userID, id uuid.UUID) (*models.DiagramSet, error) {
	row, err := s.repo.FindVisibleByID(context.Background(), userID, id)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	rows := []models.DiagramSet{*row}
	rows, err = s.applyPublishedSnapshotsForViewer(userID, rows)
	if err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, ErrNotFound
	}
	return &rows[0], nil
}

// ThumbnailRef returns the MinIO object key for a diagram's pre-rendered
// thumbnail, but only when it is in `ready` status. A missing diagram, an
// unrendered one, or one whose render failed all return ErrNotFound — the
// thumbnail proxy then answers 404 and the card falls back to client render.
// (task 202605210841)
func (s *Service) ThumbnailRef(userID, id uuid.UUID) (string, error) {
	row, err := s.repo.FindThumbnailRef(context.Background(), userID, id)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", err
	}
	if row.ThumbnailStatus != models.ThumbnailReady || row.Thumbnail == "" {
		return "", ErrNotFound
	}
	return row.Thumbnail, nil
}

// Create inserts a user-authored diagram and any user-namespace tags supplied
// in the request, then queues a re-index job (if an indexer is wired).
func (s *Service) Create(req CreateDiagramSetRequest, userID uuid.UUID) (*models.DiagramSet, error) {
	return s.createWithSourceKind(req, userID, models.DiagramSourceUser)
}

// CreateAIGenerated inserts an AI-generated diagram asset on behalf of a user.
// The public /diagrams create endpoint continues to call Create and therefore
// cannot self-select source_kind=ai_generated.
func (s *Service) CreateAIGenerated(req CreateDiagramSetRequest, userID uuid.UUID) (*models.DiagramSet, error) {
	return s.createWithSourceKind(req, userID, models.DiagramSourceAIGenerated)
}

func (s *Service) createWithSourceKind(req CreateDiagramSetRequest, userID uuid.UUID, sourceKind models.DiagramSourceKind) (*models.DiagramSet, error) {
	irJSON, err := normalizeOptionalJSON(req.IR)
	if err != nil {
		return nil, err
	}
	row := models.DiagramSet{
		Name:            req.Name,
		Engine:          req.Engine,
		Source:          req.Source,
		IR:              irJSON,
		Description:     req.Description,
		Thumbnail:       req.Thumbnail,
		ThumbnailStatus: models.ThumbnailPending,
		Author:          userID.String(),
		SourceKind:      sourceKind,
		Visibility:      models.VisibilityPrivate,
		Status:          "draft",
		OwnerID:         userID,
	}
	if err := s.repo.CreateDiagramSet(context.Background(), &row); err != nil {
		return nil, err
	}
	s.enqueueParadigmExtractionBestEffort(row.ID, row.Source)
	if err := s.replaceUserTags(row.ID, req.Tags); err != nil {
		return nil, err
	}
	s.enqueueReindexBestEffort(row.ID)
	return s.Get(userID, row.ID)
}

// Update patches mutable fields. If req.Tags is non-nil the user-namespace
// tag set is replaced (auto tags are not touched). Re-indexing is queued
// only when content-relevant fields actually changed.
func (s *Service) Update(userID, id uuid.UUID, req UpdateDiagramSetRequest) (*models.DiagramSet, error) {
	row, err := s.getMutableDiagramSet(userID, id, "update")
	if err != nil {
		return nil, err
	}

	updates := map[string]any{}
	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Engine != nil {
		updates["engine"] = *req.Engine
		updates["thumbnail_status"] = models.ThumbnailPending
	}
	if req.Source != nil {
		updates["source"] = *req.Source
		// Source drives the rendered thumbnail — flag it for re-render so the
		// reconciler picks the row up. (task 202605210841)
		updates["thumbnail_status"] = models.ThumbnailPending
	}
	if req.IR != nil {
		irJSON, err := normalizeOptionalJSON(*req.IR)
		if err != nil {
			return nil, err
		}
		updates["ir"] = irJSON
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}
	if req.Thumbnail != nil {
		updates["thumbnail"] = *req.Thumbnail
	}
	if len(updates) > 0 {
		if err := s.repo.UpdateDiagramSetFields(context.Background(), row, updates); err != nil {
			return nil, err
		}
	}
	if req.Source != nil {
		s.enqueueParadigmExtractionBestEffort(id, *req.Source)
	}
	if req.Tags != nil {
		if err := s.replaceUserTags(id, *req.Tags); err != nil {
			return nil, err
		}
	}

	// Only re-embed when something the indexer actually consumes changed.
	// Thumbnail-only edits skip the queue.
	if req.Name != nil || req.Engine != nil || req.Source != nil || req.IR != nil || req.Description != nil || req.Tags != nil {
		s.enqueueReindexBestEffort(id)
	}
	return s.Get(userID, id)
}

// Delete removes a diagram and cascades to its tags / embeddings / index jobs.
// Builtin rows are read-only (task 202605190202).
func (s *Service) Delete(userID, id uuid.UUID) error {
	row, err := s.getMutableDiagramSet(userID, id, "delete")
	if err != nil {
		return err
	}
	rowsAffected, err := s.repo.DeleteDiagramSet(context.Background(), userID, id)
	if err != nil {
		return err
	}
	if rowsAffected == 0 {
		return ErrNotFound
	}
	// Cascade-remove the pre-rendered thumbnail object so deleted diagrams do
	// not leave orphans in the bucket. Best-effort: a failure here must not
	// fail the delete. (task 202605210841)
	if s.thumbStore != nil && row.Thumbnail != "" {
		if err := s.thumbStore.Delete(context.Background(), row.Thumbnail); err != nil {
			s.logger.Warn("delete thumbnail object failed", "id", id, "key", row.Thumbnail, "error", err)
		}
	}
	return nil
}

// Fork 在 userID 名下创建一个 srcID 的 fork 副本。
// 安全判定：srcID 必须是 public 资产（visibility='public'），
// 否则返回 ErrNotFound（既对外屏蔽存在性，也防止 fork 私有资产）。
// fork 者可以 fork 自己的已发布资产；fork 后断开上游联动（forked_from 仅记血缘）。
//
// TODO(market): codeset/skill/范式 fork 留 TODO，当前仅支持 diagram。
func (s *Service) Fork(userID, srcID uuid.UUID) (*models.DiagramSet, error) {
	// 1. 取源行，必须满足统一 public scope。
	src, err := s.repo.FindPublicByID(context.Background(), srcID)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if existingID, err := s.repo.FindActiveForkID(context.Background(), assets.ForkGuardOptions{
		Table:          "diagram_sets",
		StatusColumn:   "status",
		InactiveStatus: "archived",
	}, userID, srcID); err != nil {
		return nil, err
	} else if existingID != nil {
		return nil, fmt.Errorf("%w: existing fork %s", ErrForkAlreadyExists, existingID.String())
	}

	// 2. 取公开呈现的内容。只有受信任 builtin 可以直接使用主表 source；
	//    任何用户图都必须有属于自身的冻结发布版本，绝不在损坏指针时回退草稿。
	forkSource := src.Source
	forkIR := src.IR
	trustedBuiltin, err := s.isTrustedBuiltin(src)
	if err != nil {
		return nil, err
	}
	if !trustedBuiltin {
		if src.PublishedVersionID == nil {
			return nil, ErrNotFound
		}
		ver, err := s.repo.FindVersionByIDAndDiagramSet(context.Background(), *src.PublishedVersionID, src.ID)
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		if err != nil {
			return nil, err
		}
		forkSource = ver.TemplateBody
		forkIR = ver.IR
	}

	// 3. 新建 fork 行：私有草稿，owner=userID，血缘=srcID。
	forkName := src.Name + " (fork)"
	newRow := models.DiagramSet{
		Name:            forkName,
		Engine:          src.Engine,
		Source:          forkSource,
		IR:              cloneStringPtr(forkIR),
		Description:     src.Description,
		ThumbnailStatus: models.ThumbnailPending,
		Author:          userID.String(),
		SourceKind:      models.DiagramSourceUser,
		Visibility:      models.VisibilityPrivate,
		Status:          "draft",
		OwnerID:         userID,
		ForkedFromID:    &srcID,
	}
	if err := s.repo.CreateDiagramSet(context.Background(), &newRow); err != nil {
		return nil, err
	}

	// 4. 复制 user 命名空间 tags（auto tags 由索引器重建，不复制）。
	for _, tag := range src.Tags {
		if tag.Namespace != models.DiagramTagUser {
			continue
		}
		t := models.DiagramTag{
			DiagramID: newRow.ID,
			Namespace: models.DiagramTagUser,
			Tag:       tag.Tag,
			Weight:    tag.Weight,
		}
		if err := s.repo.CreateDiagramTag(context.Background(), &t); err != nil {
			s.logger.Warn("fork: copy tag failed", "diagram_id", newRow.ID, "tag", tag.Tag, "error", err)
		}
	}

	s.enqueueReindexBestEffort(newRow.ID)
	s.enqueueParadigmExtractionBestEffort(newRow.ID, newRow.Source)
	return s.Get(userID, newRow.ID)
}

// EnqueueReindex queues a single explicit re-index job. Returns the job id,
// or a placeholder string when no indexer is wired (development without
// embedder credentials, etc.).
func (s *Service) EnqueueReindex(userID, id uuid.UUID) (string, error) {
	if _, err := s.getMutableDiagramSet(userID, id, "reindex"); err != nil {
		return "", err
	}
	if s.queue == nil {
		return "indexer-not-configured", nil
	}
	jobID, err := s.queue.Enqueue(id)
	if err != nil {
		return "", err
	}
	return jobID.String(), nil
}

// Search applies the SQL filter; if an embedder is wired and req.Intent is
// non-empty, it additionally ranks by pgvector cosine distance on the content
// embedding. Style-path ranking (when StyleRefID is set) is layered in by
// reading the referenced diagram's style vector and ordering by cosine
// distance against it; results from both paths are merged with weighted
// scoring (content 0.6, style 0.3, sql baseline 0.1).
func (s *Service) Search(userID uuid.UUID, req SearchDiagramSetRequest) ([]SearchMatch, error) {
	topK := req.TopK
	if topK <= 0 || topK > 50 {
		topK = 6
	}

	useVector := s.embedder != nil && s.embedder.Available() &&
		(strings.TrimSpace(req.Intent) != "" || req.StyleRefID != "")

	if !useVector {
		return s.heuristicSearch(userID, req, topK)
	}

	ctx := context.Background()
	contentScores := map[uuid.UUID]float32{}
	styleScores := map[uuid.UUID]float32{}

	if strings.TrimSpace(req.Intent) != "" {
		hits, err := s.vectorSearch(ctx, userID, models.DiagramEmbeddingContent, req.Intent, req.Engine, topK*3)
		if err != nil {
			s.logger.Warn("content vector search failed; falling back to heuristic", "error", err)
			return s.heuristicSearch(userID, req, topK)
		}
		for _, h := range hits {
			contentScores[h.DiagramID] = cosineScore(h.Distance)
		}
	}
	if req.StyleRefID != "" {
		refID, err := uuid.Parse(req.StyleRefID)
		if err == nil {
			hits, err := s.styleSearchByRef(ctx, userID, refID, req.Engine, topK*3)
			if err == nil {
				for _, h := range hits {
					if h.DiagramID == refID {
						continue // don't score the reference itself
					}
					styleScores[h.DiagramID] = cosineScore(h.Distance)
				}
			} else {
				s.logger.Warn("style vector search failed", "error", err)
			}
		}
	}

	// Union of candidate ids
	ids := map[uuid.UUID]struct{}{}
	for id := range contentScores {
		ids[id] = struct{}{}
	}
	for id := range styleScores {
		ids[id] = struct{}{}
	}
	if len(ids) == 0 {
		return s.heuristicSearch(userID, req, topK)
	}

	idList := make([]uuid.UUID, 0, len(ids))
	for id := range ids {
		idList = append(idList, id)
	}
	rows, err := s.repo.ListDiagramSetsByIDs(context.Background(), userID, idList)
	if err != nil {
		return nil, err
	}
	rows, err = s.applyPublishedSnapshotsForViewer(userID, rows)
	if err != nil {
		return nil, err
	}
	rowByID := make(map[uuid.UUID]*models.DiagramSet, len(rows))
	for i := range rows {
		rowByID[rows[i].ID] = &rows[i]
	}

	matches := make([]SearchMatch, 0, len(rowByID))
	for id, r := range rowByID {
		c := contentScores[id]
		st := styleScores[id]
		final := 0.6*c + 0.3*st + 0.1 // baseline SQL hit
		if final > 1.0 {
			final = 1.0
		}
		matches = append(matches, SearchMatch{
			Diagram: ToDiagramResponse(r),
			Scores:  map[string]float32{"content": c, "style": st},
			Final:   final,
		})
	}

	// Sort by Final desc, truncate to topK
	sortMatchesDesc(matches)
	if len(matches) > topK {
		matches = matches[:topK]
	}
	return matches, nil
}

// heuristicSearch is the no-embedder fallback originally written in P1-β.
func (s *Service) heuristicSearch(userID uuid.UUID, req SearchDiagramSetRequest, topK int) ([]SearchMatch, error) {
	rows, _, err := s.List(userID, ListFilter{
		Engine:   req.Engine,
		Tags:     req.Tags,
		Query:    req.Intent,
		Page:     1,
		PageSize: topK,
	})
	if err != nil {
		return nil, err
	}

	matches := make([]SearchMatch, 0, len(rows))
	for i := range rows {
		r := rows[i]
		score := float32(0.5)
		if req.Engine != "" && r.Engine == req.Engine {
			score += 0.2
		}
		if req.Intent != "" && strings.Contains(
			strings.ToLower(r.Name+" "+r.Description),
			strings.ToLower(req.Intent),
		) {
			score += 0.2
		}
		if len(req.Tags) > 0 {
			have := make(map[string]bool, len(r.Tags))
			for _, t := range r.Tags {
				have[t.Tag] = true
			}
			hits := 0
			for _, want := range req.Tags {
				if have[want] {
					hits++
				}
			}
			score += float32(hits) / float32(len(req.Tags)) * 0.1
		}
		if score > 1.0 {
			score = 1.0
		}
		matches = append(matches, SearchMatch{
			Diagram: ToDiagramResponse(&r),
			Scores:  map[string]float32{"sql": score},
			Final:   score,
		})
	}
	return matches, nil
}

type vectorHit struct {
	DiagramID uuid.UUID `gorm:"column:diagram_id"`
	Distance  float32   `gorm:"column:distance"`
}

// vectorSearch embeds the query string and runs a pgvector cosine search
// against the (kind, embModel) embedding column, optionally filtered by engine.
func (s *Service) vectorSearch(ctx context.Context, userID uuid.UUID, kind models.DiagramEmbeddingKind, query, engine string, limit int) ([]vectorHit, error) {
	vecs, err := s.embedder.Embed(ctx, []string{query})
	if err != nil {
		return nil, err
	}
	if len(vecs) == 0 || len(vecs[0]) == 0 {
		return nil, errors.New("embedder returned empty vector")
	}
	qv := pgvector.NewVector(vecs[0])
	return s.repo.VectorSearch(context.Background(), userID, kind, s.embModel, qv, engine, limit)
}

// styleSearchByRef loads the reference diagram's style vector and ranks
// candidates by cosine distance against it.
func (s *Service) styleSearchByRef(ctx context.Context, userID, refID uuid.UUID, engine string, limit int) ([]vectorHit, error) {
	_ = ctx
	ref, err := s.repo.FindStyleEmbeddingByDiagramID(context.Background(), userID, refID, s.embModel)
	if err != nil {
		return nil, err
	}
	return s.repo.VectorSearch(context.Background(), userID, models.DiagramEmbeddingStyle, s.embModel, ref.Vector, engine, limit)
}

// cosineScore maps pgvector's cosine distance ∈ [0, 2] to a similarity score
// ∈ [0, 1], with 0 distance → score 1.
func cosineScore(distance float32) float32 {
	s := 1.0 - distance/2.0
	if s < 0 {
		return 0
	}
	if s > 1 {
		return 1
	}
	return s
}

func sortMatchesDesc(m []SearchMatch) {
	for i := 1; i < len(m); i++ {
		for j := i; j > 0 && m[j].Final > m[j-1].Final; j-- {
			m[j], m[j-1] = m[j-1], m[j]
		}
	}
}

func (s *Service) applyPublishedSnapshotsForViewer(userID uuid.UUID, rows []models.DiagramSet) ([]models.DiagramSet, error) {
	if len(rows) == 0 {
		return rows, nil
	}

	// 收集所有「已发布」行的版本（owner + 非 owner 都要）：非 owner 用于把 source 覆盖为
	// 发布快照；owner 用于按内容算 has_unpublished_changes（发布版 body vs 当前 source）。
	versionIDs := make([]uuid.UUID, 0)
	seen := map[uuid.UUID]struct{}{}
	for i := range rows {
		row := &rows[i]
		if row.PublishedVersionID == nil {
			continue
		}
		versionID := *row.PublishedVersionID
		if _, ok := seen[versionID]; ok {
			continue
		}
		seen[versionID] = struct{}{}
		versionIDs = append(versionIDs, versionID)
	}

	byID := make(map[uuid.UUID]models.DiagramSetVersion)
	if len(versionIDs) > 0 {
		versions, err := s.repo.ListVersionsByIDs(context.Background(), versionIDs)
		if err != nil {
			return nil, err
		}
		for i := range versions {
			v := versions[i]
			byID[v.ID] = v
		}
	}

	projected := make([]models.DiagramSet, 0, len(rows))
	for i := range rows {
		row := &rows[i]
		// has_unpublished_changes 是 owner-only 信号；builtin / 非 owner 恒 false（不泄漏）。
		row.HasUnpublishedChanges = false
		trustedBuiltin, err := s.isTrustedBuiltin(row)
		if err != nil {
			return nil, err
		}
		if trustedBuiltin {
			projected = append(projected, *row)
			continue
		}
		owner := isDiagramOwner(row, userID)
		if row.PublishedVersionID == nil {
			// 未发布：owner 视角即「有未发布内容」；非 owner 本就看不到该行。
			row.HasUnpublishedChanges = owner
			if owner {
				projected = append(projected, *row)
			}
			continue
		}
		version, ok := byID[*row.PublishedVersionID]
		if !ok {
			if owner {
				return nil, errors.New("published diagram version not found")
			}
			continue
		}
		if version.DiagramSetID != row.ID {
			if owner {
				return nil, errors.New("published diagram version belongs to another diagram")
			}
			continue
		}
		if owner {
			// owner 看最新草稿（不覆盖 source）；按内容比对发布版算 flag——
			// 不依赖 latest_version_no（Update 改 source 不 bump 版本号会让旧式判定失灵）。
			row.HasUnpublishedChanges = version.TemplateBody != row.Source || !stringPtrEqual(version.IR, row.IR)
			projected = append(projected, *row)
			continue
		}
		// 非 owner：公共读返回发布快照，flag 保持 false。
		row.Source = version.TemplateBody
		row.IR = cloneStringPtr(version.IR)
		row.Thumbnail = ""
		row.ThumbnailStatus = models.ThumbnailPending
		projected = append(projected, *row)
	}
	return projected, nil
}

func (s *Service) isTrustedBuiltin(row *models.DiagramSet) (bool, error) {
	if row.SourceKind != models.DiagramSourceBuiltin {
		return false, nil
	}
	// Old seed rows used NULL owner_id; retain their established read-only
	// platform meaning while current rows must be owned by the platform account.
	if row.OwnerID == uuid.Nil {
		return true, nil
	}
	return s.repo.IsPlatformOwner(context.Background(), row.OwnerID)
}

func cloneStringPtr(in *string) *string {
	if in == nil {
		return nil
	}
	out := *in
	return &out
}

func stringPtrEqual(a, b *string) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

// enqueueReindexBestEffort fires an index job without bubbling errors up to
// the request path — a temporarily wedged queue must not break Create / Update.
func (s *Service) enqueueReindexBestEffort(id uuid.UUID) {
	if s.queue == nil {
		return
	}
	if _, err := s.queue.Enqueue(id); err != nil {
		s.logger.Warn("enqueue reindex failed", "diagram_id", id, "error", err)
	}
}

func (s *Service) enqueueParadigmExtractionBestEffort(id uuid.UUID, source string) {
	if s.paradigmExtractionEnqueuer == nil || !paradigmextraction.DiagramContentEligible(source) {
		return
	}
	if err := s.paradigmExtractionEnqueuer.Enqueue(context.Background(), models.ParadigmAssetKindDiagram, id); err != nil {
		s.logger.Warn("enqueue paradigm extraction failed", "asset_kind", models.ParadigmAssetKindDiagram, "asset_id", id, "error", err)
	}
}

// replaceUserTags swaps the entire user-namespace tag set for one diagram.
// Auto-namespace tags are left intact so a re-indexing pass can independently
// rewrite them. Tag weight defaults to 1.0 when not supplied.
func (s *Service) replaceUserTags(diagramID uuid.UUID, inputs []DiagramTagInput) error {
	if err := s.repo.DeleteUserTags(context.Background(), diagramID); err != nil {
		return err
	}
	for _, in := range inputs {
		weight := in.Weight
		if weight <= 0 {
			weight = 1.0
		}
		t := models.DiagramTag{
			DiagramID: diagramID,
			Namespace: models.DiagramTagUser,
			Tag:       in.Tag,
			Weight:    weight,
		}
		if err := s.repo.CreateDiagramTag(context.Background(), &t); err != nil {
			return err
		}
	}
	return nil
}
