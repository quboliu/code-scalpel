package diagramir

// Type is the semantic diagram family. The IR intentionally models the
// boxes-and-arrows subset; rich DSL-native diagram types stay on their direct
// engine paths.
type Type string

const (
	TypeFlowchart    Type = "flowchart"
	TypeCallgraph    Type = "callgraph"
	TypeArchitecture Type = "architecture"
	TypeER           Type = "er"
	TypeClass        Type = "class"
	TypeState        Type = "state"
	TypeOrgchart     Type = "orgchart"
	TypeMindmap      Type = "mindmap"
	TypeTree         Type = "tree"
	TypeGraph        Type = "graph"
)

// Direction is a Graphviz rankdir hint.
type Direction string

const (
	DirectionTB Direction = "TB"
	DirectionLR Direction = "LR"
	DirectionBT Direction = "BT"
	DirectionRL Direction = "RL"
)

// Shape is the closed node vocabulary accepted from the LLM.
type Shape string

const (
	ShapeStart     Shape = "start"
	ShapeEnd       Shape = "end"
	ShapeProcess   Shape = "process"
	ShapeDecision  Shape = "decision"
	ShapeData      Shape = "data"
	ShapeDB        Shape = "db"
	ShapeActor     Shape = "actor"
	ShapeComponent Shape = "component"
	ShapeClass     Shape = "class"
	ShapeState     Shape = "state"
	ShapeNote      Shape = "note"
)

// EdgeKind is the closed edge vocabulary accepted from the LLM.
type EdgeKind string

const (
	EdgeKindArrow      EdgeKind = "arrow"
	EdgeKindDashed     EdgeKind = "dashed"
	EdgeKindInherit    EdgeKind = "inherit"
	EdgeKindCompose    EdgeKind = "compose"
	EdgeKindAssoc      EdgeKind = "assoc"
	EdgeKindDependency EdgeKind = "dependency"
)

// EdgeDir controls arrowheads.
type EdgeDir string

const (
	EdgeDirForward EdgeDir = "forward"
	EdgeDirNone    EdgeDir = "none"
	EdgeDirBoth    EdgeDir = "both"
)

// IR is the canonical semantic artifact for drawio Phase 1.
type IR struct {
	Type      Type      `json:"type"`
	Direction Direction `json:"direction"`
	Nodes     []Node    `json:"nodes"`
	Edges     []Edge    `json:"edges"`
	Groups    []Group   `json:"groups,omitempty"`
}

type Node struct {
	ID    string `json:"id"`
	Label string `json:"label"`
	Shape Shape  `json:"shape"`
	Group string `json:"group,omitempty"`
	Style Style  `json:"style,omitempty"`
}

type Edge struct {
	From  string   `json:"from"`
	To    string   `json:"to"`
	Label string   `json:"label,omitempty"`
	Kind  EdgeKind `json:"kind"`
	Dir   EdgeDir  `json:"dir"`
}

type Group struct {
	ID      string   `json:"id"`
	Label   string   `json:"label"`
	Members []string `json:"members"`
	Style   Style    `json:"style,omitempty"`
}

type Style struct {
	Fill   string `json:"fill,omitempty"`
	Stroke string `json:"stroke,omitempty"`
}

type Rect struct {
	X float64
	Y float64
	W float64
	H float64
}

type Point struct {
	X float64
	Y float64
}

type LayoutResult struct {
	Nodes map[string]Rect
	Edges map[string][]Point
}

// JSONSchema is the Phase 1 IR contract used in drawio prompts. It is kept
// close to the Go types so prompt changes and parser changes stay aligned.
const JSONSchema = `{
  "type": "flowchart|callgraph|architecture|er|class|state|orgchart|mindmap|tree|graph",
  "direction": "TB|LR|BT|RL",
  "nodes": [
    {"id": "n1", "label": "plain text", "shape": "start|end|process|decision|data|db|actor|component|class|state|note", "group": "g1", "style": {"fill": "#dae8fc", "stroke": "#6c8ebf"}}
  ],
  "edges": [
    {"from": "n1", "to": "n2", "label": "optional text", "kind": "arrow|dashed|inherit|compose|assoc|dependency", "dir": "forward|none|both"}
  ],
  "groups": [
    {"id": "g1", "label": "group label", "members": ["n1", "n2"], "style": {"fill": "#f5f5f5", "stroke": "#999999"}}
  ]
}`
