package query

import "context"

// EntitySummary is a lightweight representation of a code entity for navigation.
type EntitySummary struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	Kind          string `json:"kind"`
	QualifiedName string `json:"qualified_name,omitempty"`
	File          string `json:"file,omitempty"`
	StartLine     int    `json:"start_line,omitempty"`
	EndLine       int    `json:"end_line,omitempty"`
	StartColumn   int    `json:"start_column,omitempty"`
	EndColumn     int    `json:"end_column,omitempty"`
	Exported      bool   `json:"exported,omitempty"`
	Signature     string `json:"signature,omitempty"`
}

// PackageSummary describes a package in the project.
type PackageSummary struct {
	Path          string `json:"path"`
	Name          string `json:"name"`
	FileCount     int    `json:"file_count"`
	TypeCount     int    `json:"type_count"`
	FunctionCount int    `json:"function_count"`
}

// EntityDetail is a comprehensive view of a single entity.
type EntityDetail struct {
	EntitySummary
	Doc        string            `json:"doc,omitempty"`
	Properties map[string]string `json:"properties,omitempty"`
	Methods    []EntitySummary   `json:"methods,omitempty"`
	Fields     []EntitySummary   `json:"fields,omitempty"`
	Implements []string          `json:"implements,omitempty"`
	Embeds     []string          `json:"embeds,omitempty"`
}

// NavigationReader is the code-navigation graph seam used by Agent graph tools.
type NavigationReader interface {
	ListPackages(ctx context.Context, projectID, filter string) ([]PackageSummary, error)
	ListPackageContents(ctx context.Context, projectID, packagePath, kind string) ([]EntitySummary, error)
	EntityDetail(ctx context.Context, projectID, entityID string) (*EntityDetail, error)
	FileDeclarations(ctx context.Context, projectID, filePath string) ([]EntitySummary, error)
}
