package graph

type CardsUaKnowledgeGraphResponse struct {
	Version string                 `json:"version"`
	Kind    string                 `json:"kind"`
	Project CardsUaProjectMeta     `json:"project"`
	Nodes   []CardsUaKnowledgeNode `json:"nodes"`
	Edges   []CardsUaKnowledgeEdge `json:"edges"`
	Layers  []CardsUaLayer         `json:"layers"`
	Tour    []CardsUaTourStep      `json:"tour"`
}

type CardsUaDomainGraphResponse struct {
	Version string              `json:"version"`
	Kind    string              `json:"kind"`
	Project CardsUaProjectMeta  `json:"project"`
	Nodes   []CardsUaDomainNode `json:"nodes"`
	Edges   []CardsUaDomainEdge `json:"edges"`
	Layers  []CardsUaLayer      `json:"layers"`
	Tour    []CardsUaTourStep   `json:"tour"`
}

type CardsUaProjectMeta struct {
	Name          string   `json:"name"`
	Languages     []string `json:"languages"`
	Frameworks    []string `json:"frameworks"`
	Description   string   `json:"description"`
	AnalyzedAt    string   `json:"analyzedAt"`
	GitCommitHash string   `json:"gitCommitHash"`
}

type CardsUaKnowledgeNode struct {
	ID            string         `json:"id"`
	Type          string         `json:"type"`
	Name          string         `json:"name"`
	FilePath      string         `json:"filePath,omitempty"`
	LineRange     []int          `json:"lineRange,omitempty"`
	Summary       string         `json:"summary"`
	Tags          []string       `json:"tags"`
	Complexity    string         `json:"complexity"`
	LanguageNotes string         `json:"languageNotes,omitempty"`
	KnowledgeMeta map[string]any `json:"knowledgeMeta,omitempty"`
}

type CardsUaDomainNode struct {
	ID            string         `json:"id"`
	Type          string         `json:"type"`
	Name          string         `json:"name"`
	FilePath      string         `json:"filePath,omitempty"`
	LineRange     []int          `json:"lineRange,omitempty"`
	Summary       string         `json:"summary"`
	Tags          []string       `json:"tags"`
	Complexity    string         `json:"complexity"`
	LanguageNotes string         `json:"languageNotes,omitempty"`
	DomainMeta    map[string]any `json:"domainMeta,omitempty"`
}

type CardsUaKnowledgeEdge struct {
	Source      string  `json:"source"`
	Target      string  `json:"target"`
	Type        string  `json:"type"`
	Direction   string  `json:"direction"`
	Description string  `json:"description,omitempty"`
	Weight      float64 `json:"weight"`
}

type CardsUaDomainEdge struct {
	Source      string  `json:"source"`
	Target      string  `json:"target"`
	Type        string  `json:"type"`
	Direction   string  `json:"direction"`
	Description string  `json:"description,omitempty"`
	Weight      float64 `json:"weight"`
}

type CardsUaLayer struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Description string   `json:"description"`
	NodeIDs     []string `json:"nodeIds"`
}

type CardsUaTourStep struct {
	Order          int      `json:"order"`
	Title          string   `json:"title"`
	Description    string   `json:"description"`
	NodeIDs        []string `json:"nodeIds"`
	LanguageLesson string   `json:"languageLesson,omitempty"`
}
