package studio

import (
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	"github.com/quboliu/code-scalpel/backend/pkg/api/doccollection"
)

// documentDrafter adapts the doccollection service to the DocumentDrafter port.
// Drafts land in the caller's lazily-created "default" collection — the same
// resolution path used by CreateFromSpaceFile / ForkDocument.
type documentDrafter struct {
	inner *doccollection.Service
}

// NewDocumentDrafter adapts doccollection.Service for Studio draft creation.
func NewDocumentDrafter(inner *doccollection.Service) DocumentDrafter {
	if inner == nil {
		return nil
	}
	return documentDrafter{inner: inner}
}

func (d documentDrafter) CreateDraftDocument(userID uuid.UUID, name string) (uuid.UUID, error) {
	collection, err := d.inner.EnsureDefaultCollection(userID)
	if err != nil {
		return uuid.Nil, err
	}
	doc, err := d.inner.CreateDocument(collection.ID, userID, doccollection.CreateDocumentRequest{
		Title: name,
	})
	if err != nil {
		return uuid.Nil, err
	}
	return doc.ID, nil
}

func (d documentDrafter) DeleteDocument(userID, documentID uuid.UUID) error {
	return d.inner.DeleteDocument(documentID, userID)
}

// diagramDrafter adapts the diagramset service to the DiagramDrafter port.
type diagramDrafter struct {
	inner *diagramset.Service
}

// NewDiagramDrafter adapts diagramset.Service for Studio draft creation.
func NewDiagramDrafter(inner *diagramset.Service) DiagramDrafter {
	if inner == nil {
		return nil
	}
	return diagramDrafter{inner: inner}
}

func (d diagramDrafter) CreateDraftDiagram(userID uuid.UUID, name, engine string) (uuid.UUID, error) {
	row, err := d.inner.Create(diagramset.CreateDiagramSetRequest{
		Name:   name,
		Engine: engine,
		Source: "",
	}, userID)
	if err != nil {
		return uuid.Nil, err
	}
	return row.ID, nil
}

func (d diagramDrafter) DeleteDiagram(userID, diagramID uuid.UUID) error {
	return d.inner.Delete(userID, diagramID)
}
