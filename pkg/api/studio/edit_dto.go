package studio

// --- POST /studio/edit ---

// EditGeometry is the bounding box of an annotation in the source/preview.
type EditGeometry struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
	W float64 `json:"w"`
	H float64 `json:"h"`
}

// EditAnnotation is one reviewer mark. selected_text + comment carry the key
// signal for the edit; geometry/mark_kind are contextual.
type EditAnnotation struct {
	Comment      string       `json:"comment"`
	MarkKind     string       `json:"mark_kind"`
	Geometry     EditGeometry `json:"geometry"`
	SelectedText *string      `json:"selected_text"`
}

// EditImage is an inline base64 image captured from the workbench.
type EditImage struct {
	MediaType  string `json:"media_type"`
	DataBase64 string `json:"data_base64"`
}

// EditRequest is the body of POST /studio/edit (the frontend CaptureBundle +
// instruction). Field names match the frontend contract exactly.
type EditRequest struct {
	FileType    string           `json:"file_type"`
	Engine      *string          `json:"engine"`
	Source      string           `json:"source"`
	Instruction string           `json:"instruction"`
	Annotations []EditAnnotation `json:"annotations"`
	Images      []EditImage      `json:"images"`
}

// EditEvent is one item yielded over POST /studio/edit SSE.
type EditEvent struct {
	Type string `json:"type"`
	Data any    `json:"data,omitempty"`
}

// EditResponse is the source.final payload of POST /studio/edit.
//
//	edited_source — full edited source for source-backed file types; null for
//	                visual file types (excalidraw/drawio), which are suggestion-only.
//	source        — DrawChat-compatible alias for edited_source when present.
//	rationale     — natural-language explanation / suggestion.
//	vision_used   — whether the supplied images were actually sent to the model.
type EditResponse struct {
	Source       *string `json:"source,omitempty"`
	EditedSource *string `json:"edited_source"`
	Rationale    string  `json:"rationale"`
	VisionUsed   bool    `json:"vision_used"`
}

// --- GET /studio/capabilities ---

// CapabilitiesResponse tells the frontend whether image capture is usable and
// which model is resolved.
type CapabilitiesResponse struct {
	Vision bool   `json:"vision"`
	Model  string `json:"model"`
}
