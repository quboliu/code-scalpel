package forkguard

import (
	"database/sql"
	"fmt"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Options describes the active-fork uniqueness predicate for one asset table.
type Options struct {
	Table          string
	OwnerColumn    string
	ForkColumn     string
	StatusColumn   string
	InactiveStatus string
	ArchivedColumn string
}

// ExistingActiveForkID returns the active fork id when ownerID already forked
// srcID. Callers decide which domain error to wrap for their API surface.
func ExistingActiveForkID(db *gorm.DB, opts Options, ownerID, srcID uuid.UUID) (*uuid.UUID, error) {
	ownerColumn := opts.OwnerColumn
	if ownerColumn == "" {
		ownerColumn = "owner_id"
	}
	forkColumn := opts.ForkColumn
	if forkColumn == "" {
		forkColumn = "forked_from_id"
	}

	query := db.Table(opts.Table).
		Select("id").
		Where(ownerColumn+" = ? AND "+forkColumn+" = ?", ownerID, srcID)
	if opts.StatusColumn != "" && opts.InactiveStatus != "" {
		query = query.Where(opts.StatusColumn+" <> ?", opts.InactiveStatus)
	}
	if opts.ArchivedColumn != "" {
		query = query.Where("("+opts.ArchivedColumn+" = ? OR "+opts.ArchivedColumn+" IS NULL)", false)
	}

	var raw sql.NullString
	err := query.Limit(1).Scan(&raw).Error
	if err != nil {
		return nil, fmt.Errorf("check existing active fork on %s: %w", opts.Table, err)
	}
	if !raw.Valid || raw.String == "" {
		return nil, nil
	}
	id, err := uuid.Parse(raw.String)
	if err != nil {
		return nil, fmt.Errorf("check existing active fork on %s: parse id %q: %w", opts.Table, raw.String, err)
	}
	return &id, nil
}
