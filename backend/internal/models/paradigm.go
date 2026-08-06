package models

import (
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// ParadigmVisibility 是范式资产的可见性。
//
// 数据库使用普通字符串列，不引入 PostgreSQL native enum；合法值
// 由模型边界校验，便于之后做兼容性演进。
type ParadigmVisibility string

const (
	ParadigmVisibilityPrivate ParadigmVisibility = "private"
	ParadigmVisibilityPublic  ParadigmVisibility = "public"
)

// ParadigmTargetKind 是范式所指导的资产类型。
type ParadigmTargetKind string

const (
	ParadigmTargetKindCodeset  ParadigmTargetKind = "codeset"
	ParadigmTargetKindDocument ParadigmTargetKind = "document"
	ParadigmTargetKindDiagram  ParadigmTargetKind = "diagram"
	ParadigmTargetKindTable    ParadigmTargetKind = "table"
)

// ParadigmOrigin 只记录范式的出身，不改变范式的资产身位。
type ParadigmOrigin string

const (
	ParadigmOriginSystem ParadigmOrigin = "system"
	ParadigmOriginUser   ParadigmOrigin = "user"
	ParadigmOriginFusion ParadigmOrigin = "fusion"
)

// ParadigmAssetKind 是可与范式建立双链的资产类型。
// table 仅是 ParadigmTargetKind 的未来插槽，S1 尚不提供表格资产双链。
type ParadigmAssetKind string

const (
	ParadigmAssetKindCodeset  ParadigmAssetKind = "codeset"
	ParadigmAssetKindDocument ParadigmAssetKind = "document"
	ParadigmAssetKindDiagram  ParadigmAssetKind = "diagram"
)

// ParadigmLinkOrigin 记录一条双链的建立方式。
type ParadigmLinkOrigin string

const (
	ParadigmLinkOriginAuto          ParadigmLinkOrigin = "auto"
	ParadigmLinkOriginManual        ParadigmLinkOrigin = "manual"
	ParadigmLinkOriginFusionInherit ParadigmLinkOrigin = "fusion-inherit"
)

var (
	ErrParadigmOwnerRequired     = errors.New("paradigm owner_id is required")
	ErrParadigmVisibilityInvalid = errors.New("paradigm visibility must be private or public")
	ErrParadigmTargetKindInvalid = errors.New("paradigm target_kind is invalid")
	ErrParadigmOriginInvalid     = errors.New("paradigm origin is invalid")
	ErrParadigmEngineRequired    = errors.New("diagram paradigm engine is required")
	ErrParadigmEngineForbidden   = errors.New("non-diagram paradigm engine must be null")
	ErrParadigmAssetKindInvalid  = errors.New("paradigm asset_kind is invalid")
	ErrParadigmLinkOriginInvalid = errors.New("paradigm link_origin is invalid")
)

func (v ParadigmVisibility) Valid() bool {
	return v == ParadigmVisibilityPrivate || v == ParadigmVisibilityPublic
}

func (k ParadigmTargetKind) Valid() bool {
	switch k {
	case ParadigmTargetKindCodeset,
		ParadigmTargetKindDocument,
		ParadigmTargetKindDiagram,
		ParadigmTargetKindTable:
		return true
	default:
		return false
	}
}

func (o ParadigmOrigin) Valid() bool {
	return o == ParadigmOriginSystem || o == ParadigmOriginUser || o == ParadigmOriginFusion
}

func (k ParadigmAssetKind) Valid() bool {
	return k == ParadigmAssetKindCodeset || k == ParadigmAssetKindDocument || k == ParadigmAssetKindDiagram
}

func (o ParadigmLinkOrigin) Valid() bool {
	return o == ParadigmLinkOriginAuto || o == ParadigmLinkOriginManual || o == ParadigmLinkOriginFusionInherit
}

// Paradigm 是所有范式类型共用的身份层。
// BodyMarkdown 是当前草稿正文的唯一事实源。
type Paradigm struct {
	ID                 uuid.UUID          `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	OwnerID            uuid.UUID          `gorm:"type:uuid;not null" json:"owner_id"`
	Visibility         ParadigmVisibility `gorm:"type:varchar(16);not null" json:"visibility"`
	TargetKind         ParadigmTargetKind `gorm:"type:varchar(16);not null" json:"target_kind"`
	Origin             ParadigmOrigin     `gorm:"type:varchar(16);not null" json:"origin"`
	Title              string             `gorm:"type:text;not null" json:"title"`
	Summary            string             `gorm:"type:text;not null" json:"summary"`
	BodyMarkdown       string             `gorm:"type:text;not null" json:"body_markdown"`
	Engine             *string            `gorm:"type:text" json:"engine,omitempty"`
	Applicability      string             `gorm:"type:text;not null" json:"applicability"`
	UserEdited         bool               `gorm:"not null;default:false" json:"user_edited"`
	ForkedFrom         *uuid.UUID         `gorm:"column:forked_from;type:uuid" json:"forked_from,omitempty"`
	PublishedVersionID *uuid.UUID         `gorm:"type:uuid" json:"published_version_id,omitempty"`
	SourceMeta         string             `gorm:"type:jsonb;not null;default:'{}'" json:"source_meta"`
	CreatedAt          time.Time          `json:"created_at"`
	UpdatedAt          time.Time          `json:"updated_at"`
}

func (Paradigm) TableName() string { return "paradigms" }

// Validate 守住范式枚举与 engine-bound 边界。
func (p *Paradigm) Validate() error {
	if p.OwnerID == uuid.Nil {
		return ErrParadigmOwnerRequired
	}
	if !p.Visibility.Valid() {
		return ErrParadigmVisibilityInvalid
	}
	if !p.TargetKind.Valid() {
		return ErrParadigmTargetKindInvalid
	}
	if !p.Origin.Valid() {
		return ErrParadigmOriginInvalid
	}
	if p.TargetKind == ParadigmTargetKindDiagram {
		if p.Engine == nil || strings.TrimSpace(*p.Engine) == "" {
			return ErrParadigmEngineRequired
		}
		return nil
	}
	if p.Engine != nil {
		return ErrParadigmEngineForbidden
	}
	return nil
}

// BeforeCreate 让所有写入入口共用同一组模型不变量。
func (p *Paradigm) BeforeCreate(_ *gorm.DB) error { return p.Validate() }

// ParadigmVersion 是当前范式正文的冻结快照。
type ParadigmVersion struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ParadigmID   uuid.UUID `gorm:"type:uuid;not null" json:"paradigm_id"`
	VersionNo    int       `gorm:"not null" json:"version_no"`
	BodyMarkdown string    `gorm:"type:text;not null" json:"body_markdown"`
	Label        string    `gorm:"type:text;not null" json:"label"`
	CreatedBy    uuid.UUID `gorm:"type:uuid;not null" json:"created_by"`
	CreatedAt    time.Time `json:"created_at"`
}

func (ParadigmVersion) TableName() string { return "paradigm_versions" }

// ParadigmAssetLink 是资产与范式之间的多对多双链。
type ParadigmAssetLink struct {
	ID         uuid.UUID          `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ParadigmID uuid.UUID          `gorm:"type:uuid;not null;uniqueIndex:uq_paradigm_asset_links_identity,priority:1;index:idx_paradigm_asset_links_paradigm" json:"paradigm_id"`
	AssetKind  ParadigmAssetKind  `gorm:"type:varchar(16);not null;uniqueIndex:uq_paradigm_asset_links_identity,priority:2;index:idx_paradigm_asset_links_asset,priority:1" json:"asset_kind"`
	AssetID    uuid.UUID          `gorm:"type:uuid;not null;uniqueIndex:uq_paradigm_asset_links_identity,priority:3;index:idx_paradigm_asset_links_asset,priority:2" json:"asset_id"`
	LinkOrigin ParadigmLinkOrigin `gorm:"type:varchar(24);not null" json:"link_origin"`
	CreatedBy  uuid.UUID          `gorm:"type:uuid;not null" json:"created_by"`
	CreatedAt  time.Time          `json:"created_at"`
}

func (ParadigmAssetLink) TableName() string { return "paradigm_asset_links" }

// Validate 守住多态双链的枚举边界。
func (l *ParadigmAssetLink) Validate() error {
	if !l.AssetKind.Valid() {
		return ErrParadigmAssetKindInvalid
	}
	if !l.LinkOrigin.Valid() {
		return ErrParadigmLinkOriginInvalid
	}
	return nil
}

func (l *ParadigmAssetLink) BeforeCreate(_ *gorm.DB) error { return l.Validate() }
