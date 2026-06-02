package space

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type ErrorResponse struct {
	Error     string `json:"error"`
	ErrorCode string `json:"error_code,omitempty"`
	Details   string `json:"details,omitempty"`
}

type SpaceNode struct {
	ID       string      `json:"id,omitempty"`
	Name     string      `json:"name"`
	Path     string      `json:"path"`
	Type     string      `json:"type"`
	FileKind string      `json:"file_kind,omitempty"`
	Size     int64       `json:"size,omitempty"`
	Locale   string      `json:"locale,omitempty"`
	// 指针切片承载 children：buildTree 用 map[string]*SpaceNode 维护节点身份，
	// 再用 append(parent.Children, node) 形成树。若改回 []SpaceNode（值切片），
	// 祖父 append 时拿到的是节点副本，之后再往 nodes[parentPath] 加孙子，副本
	// 不会同步，二级及以下子树会全部丢失（曾发生过该 bug，见
	// tasks/202605231103-space-module-acceptance-test/）。
	Children []*SpaceNode `json:"children,omitempty"`
}

type SpaceTreeResponse struct {
	Root       SpaceNode `json:"root"`
	TotalFiles int       `json:"total_files"`
	TotalDirs  int       `json:"total_dirs"`
}

type SpaceItemResponse struct {
	ID                string          `json:"id"`
	ProjectID         string          `json:"project_id"`
	ParentID          *string         `json:"parent_id,omitempty"`
	Path              string          `json:"path"`
	Name              string          `json:"name"`
	ItemType          string          `json:"item_type"`
	FileKind          string          `json:"file_kind"`
	MimeType          string          `json:"mime_type,omitempty"`
	Extension         string          `json:"extension,omitempty"`
	StorageBackend    string          `json:"storage_backend"`
	CurrentRevisionID *string         `json:"current_revision_id,omitempty"`
	SourceKind        string          `json:"source_kind"`
	SourceSessionID   *string         `json:"source_session_id,omitempty"`
	SourceJobID       *string         `json:"source_job_id,omitempty"`
	SourceCommitHash  string          `json:"source_commit_hash,omitempty"`
	ProfileRole       string          `json:"profile_role,omitempty"`
	ProfileGroupID    *string         `json:"profile_group_id,omitempty"`
	Locale            string          `json:"locale,omitempty"`
	Visibility        string          `json:"visibility"`
	Metadata          json.RawMessage `json:"metadata"`
	CreatedAt         string          `json:"created_at"`
	UpdatedAt         string          `json:"updated_at"`
}

type SpaceContentResponse struct {
	Item      SpaceItemResponse `json:"item"`
	Revision  *RevisionResponse `json:"revision,omitempty"`
	Content   string            `json:"content"`
	Encoding  string            `json:"encoding"`
	Size      int64             `json:"size"`
	LineCount int               `json:"line_count"`
	IsBinary  bool              `json:"is_binary"`
}

type RevisionResponse struct {
	ID             string          `json:"id"`
	ItemID         string          `json:"item_id"`
	ProjectID      string          `json:"project_id"`
	VersionNo      int             `json:"version_no"`
	ContentMeta    json.RawMessage `json:"content_meta"`
	SizeBytes      int64           `json:"size_bytes"`
	ChecksumSHA256 string          `json:"checksum_sha256"`
	Encoding       string          `json:"encoding"`
	ChangeSummary  string          `json:"change_summary,omitempty"`
	CreatedBy      string          `json:"created_by"`
	CreatedAt      string          `json:"created_at"`
}

type RenameItemRequest struct {
	FromPath           string  `json:"from_path" binding:"required,min=1,max=2048"`
	ToPath             string  `json:"to_path" binding:"required,min=1,max=2048"`
	ExpectedRevisionID *string `json:"expected_revision_id" binding:"omitempty,uuid"`
	Overwrite          bool    `json:"overwrite"`
	DryRun             bool    `json:"dry_run"`
}

type DeleteItemRequest struct {
	Path              string  `form:"path" binding:"required,min=1,max=2048"`
	ExpectedRevisionID *string `form:"expected_revision_id" binding:"omitempty,uuid"`
}

type ListRevisionsResponse struct {
	Revisions []RevisionResponse `json:"revisions"`
	Total     int64              `json:"total"`
}

type DeleteItemResponse struct {
	DeletedItems int64 `json:"deleted_items"`
}

type RenameItemResponse struct {
	Item         SpaceItemResponse `json:"item"`
	ChangedItems int64            `json:"changed_items"`
	DryRun       bool             `json:"dry_run,omitempty"`
}

type CreateItemRequest struct {
	Path          string `json:"path" binding:"required,min=1,max=2048"`
	ItemType      string `json:"item_type" binding:"omitempty,oneof=file directory"`
	Content       string `json:"content"`
	Visibility    string `json:"visibility" binding:"omitempty,oneof=project private"`
	ChangeSummary string `json:"change_summary"`
}

type UpdateContentRequest struct {
	BaseRevisionID *string `json:"base_revision_id" binding:"omitempty,uuid"`
	Content        string  `json:"content"`
	ChangeSummary  string  `json:"change_summary"`
}

// CollabTokenResponse hands the browser a short-lived JWT it relays to
// the Hocuspocus sidecar to authenticate the WebSocket.
// task 202605241047-space-storage-m2-collab.
type CollabTokenResponse struct {
	Token     string `json:"token"`
	ExpiresAt string `json:"expires_at"`
	WSURL     string `json:"ws_url,omitempty"`
}

// CollabSnapshotResponse is what the sidecar's `fetch` extension reads
// back when it first opens a doc.
type CollabSnapshotResponse struct {
	ItemID             string  `json:"item_id"`
	YDocBase64         string  `json:"ydoc_base64"`
	SnapshotRevisionID *string `json:"snapshot_revision_id,omitempty"`
	UpdateCount        int64   `json:"update_count"`
}

// CollabSnapshotRequest is what the sidecar's `store` extension pushes
// on debounce. Markdown is optional — when the sidecar can render it,
// we materialize a regular revision so non-collab readers see fresh
// content; when it's empty, we just persist the ydoc binary.
type CollabSnapshotRequest struct {
	ItemID      string `json:"item_id" binding:"required,uuid"`
	YDocBase64  string `json:"ydoc_base64" binding:"required"`
	Markdown    string `json:"markdown"`
	UpdateCount int64  `json:"update_count"`
}

type CollabStoreResponse struct {
	SnapshotRevisionID string `json:"snapshot_revision_id,omitempty"`
}

// UploadInitRequest is the client's pre-upload handshake.
// task 202605240923-m1-T5. Client computes sha256 first, then asks the
// server whether the blob already exists (秒传 dedup) or whether a
// presigned upload slot should be allocated.
type UploadInitRequest struct {
	SHA256   string `json:"sha256" binding:"required,len=64,hexadecimal"`
	Size     int64  `json:"size" binding:"required,gt=0"`
	MimeType string `json:"mime_type"`
	FilePath string `json:"file_path" binding:"required,min=1,max=2048"`
}

type UploadInitResponse struct {
	BlobID    string `json:"blob_id"`
	Dedup     bool   `json:"dedup"`
	UploadURL string `json:"upload_url,omitempty"`
	ObjectKey string `json:"object_key,omitempty"`
	ExpiresAt string `json:"expires_at,omitempty"`
}

// UploadCompleteRequest finalizes a presigned upload: the client has
// PUT'd the bytes directly to MinIO; the server verifies the object
// exists, marks the blob committed, and creates the Space item/revision.
//
// task 202605240923-m1-T5.
type UploadCompleteRequest struct {
	BlobID        string `json:"blob_id" binding:"required,uuid"`
	FilePath      string `json:"file_path" binding:"required,min=1,max=2048"`
	Visibility    string `json:"visibility" binding:"omitempty,oneof=project private"`
	ChangeSummary string `json:"change_summary"`
}

type UploadCompleteResponse struct {
	Item     SpaceItemResponse `json:"item"`
	Revision RevisionResponse  `json:"revision"`
}

type ProfileCardResponse struct {
	Status  SpaceProfileStatusResponse `json:"status"`
	Found   bool                       `json:"found"`
	Item    *SpaceItemResponse         `json:"item,omitempty"`
	Content *SpaceContentResponse      `json:"content,omitempty"`
}

type SpaceProfileStatusResponse struct {
	ProjectID         string  `json:"project_id"`
	ProfileGroupID    *string `json:"profile_group_id,omitempty"`
	Status            string  `json:"status"`
	TranslationStatus string  `json:"translation_status"`
	ZhItemID          *string `json:"zh_item_id,omitempty"`
	EnItemID          *string `json:"en_item_id,omitempty"`
	ZhRevisionID      *string `json:"zh_revision_id,omitempty"`
	EnRevisionID      *string `json:"en_revision_id,omitempty"`
	LatestSessionID   *string `json:"latest_session_id,omitempty"`
	LatestSourceJobID *string `json:"latest_source_job_id,omitempty"`
	LatestCommitHash  string  `json:"latest_commit_hash,omitempty"`
	ErrorMessage      string  `json:"error_message,omitempty"`
	GeneratedAt       *string `json:"generated_at,omitempty"`
	UpdatedAt         *string `json:"updated_at,omitempty"`
	IsStale           bool    `json:"is_stale,omitempty"`
	CanRetry          bool    `json:"can_retry,omitempty"`
	LastPhase         string  `json:"last_phase,omitempty"`
	LastError         string  `json:"last_error,omitempty"`
}

// PromotedDocumentResponse 是 POST /space/my-files/:itemId/promote 的响应体，
// 结构与 doccollection.DocumentResponse 保持一致，避免引入跨包依赖。
// task 202606012200-phase-c2-promote
type PromotedDocumentResponse struct {
	ID                  string          `json:"id"`
	CollectionID        string          `json:"collection_id"`
	Title               string          `json:"title"`
	Markdown            string          `json:"markdown,omitempty"`
	WordCount           int             `json:"word_count"`
	Tags                json.RawMessage `json:"tags"`
	Content             json.RawMessage `json:"content"`
	Attachments         json.RawMessage `json:"attachments"`
	SourceSpaceItemID   *string         `json:"source_space_item_id,omitempty"`
	IsArchived          bool            `json:"is_archived"`
	IsPinned            bool            `json:"is_pinned"`
	HasUnpublishedChanges bool          `json:"has_unpublished_changes"`
	CreatedBy           string          `json:"created_by"`
	CreatedAt           string          `json:"created_at"`
	UpdatedAt           string          `json:"updated_at"`
}

// ToPromotedDocumentResponse 将 models.Document 转为 PromotedDocumentResponse。
func ToPromotedDocumentResponse(d *models.Document) PromotedDocumentResponse {
	tags := json.RawMessage(d.Tags)
	if len(tags) == 0 {
		tags = json.RawMessage("[]")
	}
	content := json.RawMessage(d.Content)
	if len(content) == 0 {
		content = json.RawMessage("{}")
	}
	attachments := json.RawMessage(d.Attachments)
	if len(attachments) == 0 {
		attachments = json.RawMessage("{}")
	}
	var sourceID *string
	if d.SourceSpaceItemID != nil {
		s := d.SourceSpaceItemID.String()
		sourceID = &s
	}
	return PromotedDocumentResponse{
		ID:                    d.ID.String(),
		CollectionID:          d.CollectionID.String(),
		Title:                 d.Title,
		Markdown:              d.Markdown,
		WordCount:             d.WordCount,
		Tags:                  tags,
		Content:               content,
		Attachments:           attachments,
		SourceSpaceItemID:     sourceID,
		IsArchived:            d.IsArchived,
		IsPinned:              d.IsPinned,
		HasUnpublishedChanges: true, // 新建 doc 无 published revision
		CreatedBy:             d.CreatedBy.String(),
		CreatedAt:             d.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:             d.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}
}

func ToItemResponse(item *models.ProjectSpaceItem) SpaceItemResponse {
	var parentID *string
	if item.ParentID != nil {
		s := item.ParentID.String()
		parentID = &s
	}
	var revID *string
	if item.CurrentRevisionID != nil {
		s := item.CurrentRevisionID.String()
		revID = &s
	}
	var sessionID *string
	if item.SourceSessionID != nil {
		s := item.SourceSessionID.String()
		sessionID = &s
	}
	var jobID *string
	if item.SourceJobID != nil {
		s := item.SourceJobID.String()
		jobID = &s
	}
	var groupID *string
	if item.ProfileGroupID != nil {
		s := item.ProfileGroupID.String()
		groupID = &s
	}
	meta := json.RawMessage(item.Metadata)
	if len(meta) == 0 {
		meta = json.RawMessage("{}")
	}
	return SpaceItemResponse{
		ID:                item.ID.String(),
		ProjectID:         item.ProjectID.String(),
		ParentID:          parentID,
		Path:              item.Path,
		Name:              item.Name,
		ItemType:          item.ItemType,
		FileKind:          item.FileKind,
		MimeType:          item.MimeType,
		Extension:         item.Extension,
		StorageBackend:    item.StorageBackend,
		CurrentRevisionID: revID,
		SourceKind:        item.SourceKind,
		SourceSessionID:   sessionID,
		SourceJobID:       jobID,
		SourceCommitHash:  item.SourceCommitHash,
		ProfileRole:       item.ProfileRole,
		ProfileGroupID:    groupID,
		Locale:            item.Locale,
		Visibility:        item.Visibility,
		Metadata:          meta,
		CreatedAt:         item.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:         item.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}
}

func ToRevisionResponse(rev *models.ProjectSpaceRevision) RevisionResponse {
	meta := json.RawMessage(rev.ContentMeta)
	if len(meta) == 0 {
		meta = json.RawMessage("{}")
	}
	return RevisionResponse{
		ID:             rev.ID.String(),
		ItemID:         rev.ItemID.String(),
		ProjectID:      rev.ProjectID.String(),
		VersionNo:      rev.VersionNo,
		ContentMeta:    meta,
		SizeBytes:      rev.SizeBytes,
		ChecksumSHA256: rev.ChecksumSHA256,
		Encoding:       rev.Encoding,
		ChangeSummary:  rev.ChangeSummary,
		CreatedBy:      rev.CreatedBy.String(),
		CreatedAt:      rev.CreatedAt.Format("2006-01-02T15:04:05Z"),
	}
}
