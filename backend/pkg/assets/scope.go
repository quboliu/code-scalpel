package assets

import (
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

const (
	DefaultOwnerColumn      = "owner_id"
	DefaultVisibilityColumn = "visibility"
	DefaultPublishedColumn  = "published_version_id"
	PublicVisibility        = "public"
)

// ScopeColumns names the asset columns used by a query. Table may be a table
// name or SQL alias; leave it empty for unqualified columns.
type ScopeColumns struct {
	Table            string
	Owner            string
	Visibility       string
	PublishedPointer string
	PublicValue      any
}

// QueryScope builds the canonical owner/public/visible predicates for assets.
type QueryScope struct {
	cols            ScopeColumns
	mode            scopeMode
	userID          uuid.UUID
	publishedOnly   bool
	publishedEquals string
}

type scopeMode int

const (
	scopeUnset scopeMode = iota
	scopeOwn
	scopePublic
	scopeVisible
)

// Scope creates a predicate builder for the standard asset shape.
func Scope(table string) QueryScope {
	return ScopeFor(ScopeColumns{Table: table})
}

// ScopeFor creates a predicate builder with custom column names.
func ScopeFor(cols ScopeColumns) QueryScope {
	cols.Owner = firstNonEmpty(cols.Owner, DefaultOwnerColumn)
	cols.Visibility = firstNonEmpty(cols.Visibility, DefaultVisibilityColumn)
	cols.PublishedPointer = firstNonEmpty(cols.PublishedPointer, DefaultPublishedColumn)
	if cols.PublicValue == nil {
		cols.PublicValue = PublicVisibility
	}
	return QueryScope{cols: cols}
}

func (s QueryScope) Own(userID uuid.UUID) QueryScope {
	s.mode = scopeOwn
	s.userID = userID
	return s
}

func (s QueryScope) Public() QueryScope {
	s.mode = scopePublic
	return s
}

func (s QueryScope) Visible(userID uuid.UUID) QueryScope {
	s.mode = scopeVisible
	s.userID = userID
	return s
}

// PublishedOnly restricts the public branch to assets that expose a frozen
// published frame. The owner branch of Visible remains draft-visible.
func (s QueryScope) PublishedOnly() QueryScope {
	s.publishedOnly = true
	s.publishedEquals = ""
	return s
}

// PublishedPointerEquals restricts the public branch to rows whose published
// pointer equals another SQL expression, such as a joined version alias.
func (s QueryScope) PublishedPointerEquals(expr string) QueryScope {
	s.publishedOnly = true
	s.publishedEquals = strings.TrimSpace(expr)
	return s
}

// Clause returns the SQL fragment and bind args for the configured scope.
func (s QueryScope) Clause() (string, []any) {
	owner := s.column(s.cols.Owner)
	publicSQL, publicArgs := s.publicClause()

	switch s.mode {
	case scopeOwn:
		return owner + " = ?", []any{s.userID}
	case scopePublic:
		return publicSQL, publicArgs
	case scopeVisible:
		return owner + " = ? OR (" + publicSQL + ")", append([]any{s.userID}, publicArgs...)
	default:
		return "1 = 1", nil
	}
}

// Gorm returns the configured scope as a GORM scope function.
func (s QueryScope) Gorm() func(*gorm.DB) *gorm.DB {
	sql, args := s.Clause()
	return func(db *gorm.DB) *gorm.DB {
		return db.Where(sql, args...)
	}
}

// Apply applies the configured scope to db.
func (s QueryScope) Apply(db *gorm.DB) *gorm.DB {
	sql, args := s.Clause()
	return db.Where(sql, args...)
}

func (s QueryScope) publicClause() (string, []any) {
	visibility := s.column(s.cols.Visibility)
	published := s.column(s.cols.PublishedPointer)

	sql := visibility + " = ?"
	args := []any{s.cols.PublicValue}
	if s.publishedOnly {
		if s.publishedEquals != "" {
			sql += " AND " + published + " = " + s.publishedEquals
		} else {
			sql += " AND " + published + " IS NOT NULL"
		}
	}
	return sql, args
}

func (s QueryScope) column(name string) string {
	if s.cols.Table == "" {
		return name
	}
	table := strings.TrimSuffix(s.cols.Table, ".")
	return table + "." + name
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if value != "" {
			return value
		}
	}
	return ""
}

// CanRead reports whether actor may read an asset with the given owner and
// already-computed public flag.
func CanRead(actor uuid.UUID, owner uuid.UUID, public bool) bool {
	return owner == actor || public
}

// CanMutate reports whether actor may mutate the asset: owner only.
func CanMutate(actor uuid.UUID, owner uuid.UUID) bool {
	return owner == actor
}
