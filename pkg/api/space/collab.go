package space

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CollabAudience is the JWT aud claim Hocuspocus enforces on its side —
// keeps a stray service token from being repurposed against the sidecar.
//
// task 202605241047-space-storage-m2-collab.
const CollabAudience = "hocuspocus"

// CollabClaims is the JWT payload exchanged between the browser, this
// backend, and the Hocuspocus sidecar. The sidecar verifies sub matches
// the connected user and doc matches the requested document.
type CollabClaims struct {
	Doc       string `json:"doc"`
	ProjectID string `json:"project_id"`
	jwt.RegisteredClaims
}

// CollabService bundles the collab endpoints' dependencies. Kept off
// space.Service so callers that don't need collab don't have to wire
// CollabConfig in.
//
// Construct via NewCollabService. If cfg.JWTSecret or cfg.InternalToken
// is empty the service operates in disabled mode — endpoints return
// ErrCollabDisabled instead of forging tokens or accepting webhooks.
type CollabService struct {
	db  *gorm.DB
	cfg config.CollabConfig
}

func NewCollabService(db *gorm.DB, cfg config.CollabConfig) *CollabService {
	return &CollabService{db: db, cfg: cfg}
}

// ErrCollabDisabled signals JWTSecret / InternalToken not configured.
var ErrCollabDisabled = errors.New("space collab disabled (set HOCUSPOCUS_JWT_SECRET and INTERNAL_TOKEN to enable)")

// ErrCollabUnauthorized covers internal-token mismatch + token forgery.
var ErrCollabUnauthorized = errors.New("space collab unauthorized")

// IssueToken signs a short-lived JWT the browser hands to Hocuspocus
// when opening the WebSocket. The token binds <user, project, item>
// so a leaked token can't be used against a different document.
func (s *CollabService) IssueToken(ctx context.Context, projectID, userID, itemID uuid.UUID) (string, time.Time, error) {
	if s.cfg.JWTSecret == "" {
		return "", time.Time{}, ErrCollabDisabled
	}
	ttl := s.cfg.TokenTTL
	if ttl <= 0 {
		ttl = 15 * time.Minute
	}
	expires := time.Now().Add(ttl)
	claims := CollabClaims{
		Doc:       itemID.String(),
		ProjectID: projectID.String(),
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID.String(),
			Audience:  jwt.ClaimStrings{CollabAudience},
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			ExpiresAt: jwt.NewNumericDate(expires),
		},
	}
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := tok.SignedString([]byte(s.cfg.JWTSecret))
	if err != nil {
		return "", time.Time{}, err
	}
	return signed, expires, nil
}

// VerifyInternalToken returns ErrCollabUnauthorized if the header value
// doesn't match the configured INTERNAL_TOKEN — guards the snapshot
// webhook endpoints from being called by anything other than the
// trusted sidecar.
func (s *CollabService) VerifyInternalToken(provided string) error {
	if s.cfg.InternalToken == "" {
		return ErrCollabDisabled
	}
	if provided != s.cfg.InternalToken {
		return ErrCollabUnauthorized
	}
	return nil
}

// FetchSnapshot returns the latest ydoc binary for an item, base64
// encoded. Returns empty body if no snapshot exists yet — Hocuspocus
// treats that as "fresh doc" and starts from a blank Yjs state.
func (s *CollabService) FetchSnapshot(ctx context.Context, itemID uuid.UUID) (*CollabSnapshotResponse, error) {
	var doc models.ProjectSpaceCollabDoc
	if err := s.db.WithContext(ctx).Where("item_id = ?", itemID).First(&doc).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &CollabSnapshotResponse{ItemID: itemID.String()}, nil
		}
		return nil, err
	}
	resp := &CollabSnapshotResponse{
		ItemID:      itemID.String(),
		YDocBase64:  base64.StdEncoding.EncodeToString(doc.YDocSnapshot),
		UpdateCount: doc.UpdateCount,
	}
	if doc.SnapshotRevisionID != nil {
		s := doc.SnapshotRevisionID.String()
		resp.SnapshotRevisionID = &s
	}
	return resp, nil
}

// StoreSnapshot is the upsert path the Hocuspocus sidecar's `store`
// extension hits when it debounces. We persist the ydoc bytes and —
// when the sidecar can render markdown — also write a regular
// project_space_revisions row so the version history stays linear.
//
// The render-to-markdown step is left to a follow-up (M2-v2) once the
// frontend Yjs<->markdown binding is wired; for now we accept any
// markdown the sidecar can hand us, but don't insist on it.
func (s *CollabService) StoreSnapshot(ctx context.Context, req CollabSnapshotRequest) (*CollabStoreResponse, error) {
	itemID, err := uuid.Parse(req.ItemID)
	if err != nil {
		return nil, fmt.Errorf("invalid item_id: %w", err)
	}
	ydoc, err := base64.StdEncoding.DecodeString(req.YDocBase64)
	if err != nil {
		return nil, fmt.Errorf("invalid ydoc_base64: %w", err)
	}

	var resp CollabStoreResponse
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		// Look up the item to know its project_id (and that it exists).
		var item models.ProjectSpaceItem
		if err := tx.Where("id = ?", itemID).First(&item).Error; err != nil {
			return err
		}

		// Upsert the collab doc snapshot.
		now := time.Now()
		doc := models.ProjectSpaceCollabDoc{
			ItemID:       itemID,
			ProjectID:    item.ProjectID,
			YDocSnapshot: ydoc,
			UpdateCount:  req.UpdateCount,
			UpdatedAt:    now,
		}
		if err := tx.Save(&doc).Error; err != nil {
			return err
		}

		// If the sidecar also handed us rendered markdown, write a
		// revision so the version chain stays authoritative for non-
		// collab readers (and the M1 blob router gets to dedup it).
		if req.Markdown != "" {
			// Reuse the existing service createRevisionData path — but
			// the legacy code wants a Service receiver and is mid-tx
			// aware. We open the door minimally here: insert a new
			// revision row directly so we don't tangle CollabService
			// and Service. The blob CAS step is deliberately skipped
			// for collab snapshots — they re-fire every 3 s, the dedup
			// hit ratio is dominated by the inline content itself, and
			// running the full CAS path on every flush would push
			// blob_id churn higher than necessary.
			var maxVersion int
			if err := tx.Model(&models.ProjectSpaceRevision{}).
				Where("item_id = ?", itemID).
				Select("COALESCE(MAX(version_no), 0)").
				Scan(&maxVersion).Error; err != nil {
				return err
			}
			rev := models.ProjectSpaceRevision{
				ItemID:           itemID,
				ProjectID:        item.ProjectID,
				VersionNo:        maxVersion + 1,
				ContentText:      req.Markdown,
				ContentMeta:      `{"source":"collab_snapshot"}`,
				SizeBytes:        int64(len(req.Markdown)),
				Encoding:         "utf-8",
				ParentRevisionID: item.CurrentRevisionID,
				ChangeSummary:    "Yjs 协作快照",
				CreatedBy:        item.UpdatedBy,
				CreatedAt:        now,
			}
			if err := tx.Create(&rev).Error; err != nil {
				return err
			}
			if err := tx.Model(&item).Updates(map[string]any{
				"current_revision_id": rev.ID,
				"updated_at":          now,
				"subtree_version":     gorm.Expr("subtree_version + 1"),
			}).Error; err != nil {
				return err
			}
			revID := rev.ID
			if err := tx.Model(&models.ProjectSpaceCollabDoc{}).
				Where("item_id = ?", itemID).
				Update("snapshot_revision_id", revID).Error; err != nil {
				return err
			}
			resp.SnapshotRevisionID = revID.String()
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &resp, nil
}
