package assets

// Kind identifies a first-class product asset type.
type Kind string

const (
	KindCodeset         Kind = "codeset"
	KindDiagram         Kind = "diagram"
	KindDocument        Kind = "doc"
	KindSkill           Kind = "skill"
	KindDiagramParadigm Kind = "diagram_paradigm"
)

// Action is an operation a product surface may expose for an asset.
type Action string

const (
	ActionView      Action = "view"
	ActionFork      Action = "fork"
	ActionReference Action = "reference"
	ActionInstall   Action = "install"
	ActionRun       Action = "run"
	ActionBorrow    Action = "borrow"
	ActionReport    Action = "report"
)

// Capability is a durable trait of an asset kind, separate from current UI actions.
type Capability string

const (
	CapabilityVersioned            Capability = "versioned"
	CapabilityPublishable          Capability = "publishable"
	CapabilityRunnable             Capability = "runnable"
	CapabilityReferenceable        Capability = "referenceable"
	CapabilityInstallable          Capability = "installable"
	CapabilityHasPublishedSnapshot Capability = "has_published_snapshot"
)

// Descriptor is the stable commercial contract for one asset kind.
type Descriptor struct {
	Kind         Kind
	Actions      []Action
	Capabilities []Capability
}

// Registry stores asset descriptors by kind.
type Registry struct {
	descriptors map[Kind]Descriptor
	order       []Kind
}

// NewRegistry creates a descriptor registry. Later descriptors with the same
// kind replace earlier ones while preserving the original order.
func NewRegistry(descriptors ...Descriptor) *Registry {
	r := &Registry{
		descriptors: make(map[Kind]Descriptor, len(descriptors)),
		order:       make([]Kind, 0, len(descriptors)),
	}
	for _, d := range descriptors {
		r.Register(d)
	}
	return r
}

// NewDefaultRegistry returns the current product asset descriptor registry.
func NewDefaultRegistry() *Registry {
	return NewRegistry(DefaultDescriptors()...)
}

// DefaultDescriptors returns the built-in descriptor set used by Market.
func DefaultDescriptors() []Descriptor {
	return []Descriptor{
		{
			Kind:    KindCodeset,
			Actions: []Action{ActionView},
		},
		{
			Kind:         KindDiagram,
			Actions:      []Action{ActionView, ActionFork},
			Capabilities: []Capability{CapabilityVersioned, CapabilityHasPublishedSnapshot},
		},
		{
			Kind:         KindDocument,
			Actions:      []Action{ActionView, ActionFork},
			Capabilities: []Capability{CapabilityVersioned, CapabilityHasPublishedSnapshot},
		},
		{
			Kind:    KindSkill,
			Actions: []Action{ActionView},
		},
		{
			Kind:         KindDiagramParadigm,
			Actions:      []Action{ActionView, ActionFork, ActionBorrow, ActionReference},
			Capabilities: []Capability{CapabilityVersioned, CapabilityReferenceable, CapabilityHasPublishedSnapshot},
		},
	}
}

// Register adds or replaces one descriptor.
func (r *Registry) Register(d Descriptor) {
	if d.Kind == "" {
		return
	}
	if r.descriptors == nil {
		r.descriptors = make(map[Kind]Descriptor)
	}
	if _, ok := r.descriptors[d.Kind]; !ok {
		r.order = append(r.order, d.Kind)
	}
	r.descriptors[d.Kind] = Descriptor{
		Kind:         d.Kind,
		Actions:      cloneActions(d.Actions),
		Capabilities: cloneCapabilities(d.Capabilities),
	}
}

// Describe returns the descriptor for kind. Unknown kinds fail closed to view only.
func (r *Registry) Describe(kind Kind) Descriptor {
	if r == nil {
		return fallbackDescriptor(kind)
	}
	d, ok := r.descriptors[kind]
	if !ok {
		return fallbackDescriptor(kind)
	}
	return Descriptor{
		Kind:         d.Kind,
		Actions:      cloneActions(d.Actions),
		Capabilities: cloneCapabilities(d.Capabilities),
	}
}

// All returns descriptors in registration order.
func (r *Registry) All() []Descriptor {
	if r == nil {
		return nil
	}
	out := make([]Descriptor, 0, len(r.order))
	for _, kind := range r.order {
		out = append(out, r.Describe(kind))
	}
	return out
}

func fallbackDescriptor(kind Kind) Descriptor {
	return Descriptor{
		Kind:         kind,
		Actions:      []Action{ActionView},
		Capabilities: []Capability{},
	}
}

func cloneActions(in []Action) []Action {
	if in == nil {
		return []Action{}
	}
	return append([]Action{}, in...)
}

func cloneCapabilities(in []Capability) []Capability {
	if in == nil {
		return []Capability{}
	}
	return append([]Capability{}, in...)
}
