package assets

import "testing"

func TestDefaultRegistryDescriptors(t *testing.T) {
	registry := NewDefaultRegistry()

	assertDescriptor(t, registry.Describe(KindDocument),
		[]Action{ActionView, ActionFork},
		[]Capability{CapabilityVersioned, CapabilityHasPublishedSnapshot},
	)
	assertDescriptor(t, registry.Describe(KindSkill),
		[]Action{ActionView},
		[]Capability{},
	)
	assertDescriptor(t, registry.Describe(KindDiagramParadigm),
		[]Action{ActionView, ActionFork, ActionBorrow, ActionReference},
		[]Capability{CapabilityVersioned, CapabilityReferenceable, CapabilityHasPublishedSnapshot},
	)
}

func TestRegistryUnknownKindFailsClosed(t *testing.T) {
	got := NewRegistry().Describe(Kind("unknown"))
	assertDescriptor(t, got, []Action{ActionView}, []Capability{})
}

func TestRegistryReturnsDefensiveCopies(t *testing.T) {
	registry := NewDefaultRegistry()
	got := registry.Describe(KindDocument)
	got.Actions[0] = ActionRun
	got.Capabilities[0] = CapabilityRunnable

	again := registry.Describe(KindDocument)
	assertDescriptor(t, again,
		[]Action{ActionView, ActionFork},
		[]Capability{CapabilityVersioned, CapabilityHasPublishedSnapshot},
	)
}

func assertDescriptor(t *testing.T, got Descriptor, wantActions []Action, wantCapabilities []Capability) {
	t.Helper()
	if !sameActions(got.Actions, wantActions) {
		t.Fatalf("%s actions = %#v, want %#v", got.Kind, got.Actions, wantActions)
	}
	if wantActions != nil && len(wantActions) == 0 && got.Actions == nil {
		t.Fatalf("%s actions is nil, want empty slice", got.Kind)
	}
	if !sameCapabilities(got.Capabilities, wantCapabilities) {
		t.Fatalf("%s capabilities = %#v, want %#v", got.Kind, got.Capabilities, wantCapabilities)
	}
	if wantCapabilities != nil && len(wantCapabilities) == 0 && got.Capabilities == nil {
		t.Fatalf("%s capabilities is nil, want empty slice", got.Kind)
	}
}

func sameActions(got, want []Action) bool {
	if len(got) != len(want) {
		return false
	}
	for i := range want {
		if got[i] != want[i] {
			return false
		}
	}
	return true
}

func sameCapabilities(got, want []Capability) bool {
	if len(got) != len(want) {
		return false
	}
	for i := range want {
		if got[i] != want[i] {
			return false
		}
	}
	return true
}
