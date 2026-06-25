package doccreation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type PublishDraftRequest struct {
	ProjectID  string  `json:"project_id" binding:"required,uuid"`
	Path       string  `json:"path"`
	RevisionID *string `json:"revision_id" binding:"omitempty,uuid"`
	ProposalID *string `json:"proposal_id" binding:"omitempty,uuid"`
	Visibility string  `json:"visibility"`
	Overwrite  bool    `json:"overwrite"`
}

type PublishDraftResponse struct {
	Document      DocumentResponse               `json:"document"`
	Revision      DocumentRevisionResponse       `json:"revision"`
	SpaceItem     PublishedSpaceItemResponse     `json:"space_item"`
	SpaceRevision PublishedSpaceRevisionResponse `json:"space_revision"`
}

type PublishedSpaceItemResponse struct {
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

type PublishedSpaceRevisionResponse struct {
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

func toPublishedSpaceItemResponse(item *models.ProjectSpaceItem) PublishedSpaceItemResponse {
	metadata := json.RawMessage(item.Metadata)
	if len(metadata) == 0 {
		metadata = json.RawMessage("{}")
	}

	return PublishedSpaceItemResponse{
		ID:                item.ID.String(),
		ProjectID:         item.ProjectID.String(),
		ParentID:          uuidString(item.ParentID),
		Path:              item.Path,
		Name:              item.Name,
		ItemType:          item.ItemType,
		FileKind:          item.FileKind,
		MimeType:          item.MimeType,
		Extension:         item.Extension,
		StorageBackend:    item.StorageBackend,
		CurrentRevisionID: uuidString(item.CurrentRevisionID),
		SourceKind:        item.SourceKind,
		SourceSessionID:   uuidString(item.SourceSessionID),
		SourceJobID:       uuidString(item.SourceJobID),
		SourceCommitHash:  item.SourceCommitHash,
		ProfileRole:       item.ProfileRole,
		ProfileGroupID:    uuidString(item.ProfileGroupID),
		Locale:            item.Locale,
		Visibility:        item.Visibility,
		Metadata:          metadata,
		CreatedAt:         formatTime(item.CreatedAt),
		UpdatedAt:         formatTime(item.UpdatedAt),
	}
}

func toPublishedSpaceRevisionResponse(rev *models.ProjectSpaceRevision) PublishedSpaceRevisionResponse {
	contentMeta := json.RawMessage(rev.ContentMeta)
	if len(contentMeta) == 0 {
		contentMeta = json.RawMessage("{}")
	}

	return PublishedSpaceRevisionResponse{
		ID:             rev.ID.String(),
		ItemID:         rev.ItemID.String(),
		ProjectID:      rev.ProjectID.String(),
		VersionNo:      rev.VersionNo,
		ContentMeta:    contentMeta,
		SizeBytes:      rev.SizeBytes,
		ChecksumSHA256: rev.ChecksumSHA256,
		Encoding:       rev.Encoding,
		ChangeSummary:  rev.ChangeSummary,
		CreatedBy:      rev.CreatedBy.String(),
		CreatedAt:      formatTime(rev.CreatedAt),
	}
}
