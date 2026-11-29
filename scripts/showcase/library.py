"""Publish source-backed reading material and link it into the code workspaces."""
from client import plate_content


def code_link(app, project, witness):
    return f"/codesets/{app.id(project)}/files?path={witness['file']}&line={witness['line']}"


def library(app):
    gin, mid, dispatch = app.items['gin_source']['points']
    parse, byteparse, random = app.items['uuid_source']['points']
    gstats = app.items['gin_source']['stats']
    ustat = app.items['uuid_source']['stats']
    for key, title, about in [
        ('runtime_collection','Go runtime walkthroughs','Source-guided notes on HTTP request dispatch and UUID handling in two pinned releases.'),
        ('review_collection','Engineering review records','Evidence, diagrams, and repeatable review techniques from the code workspaces.')]:
        slug = key.replace('_','-')+'-showcase'
        app.ensure(key,'/document-collections','collections',{'slug':slug},'/document-collections',
                   {'name':title,'slug':slug,'description':about})
    def cite(p,w):
        return f"[{w['file']}:{w['line']}]({code_link(app,p,w)})"
    docs = [
        ('routing_doc','runtime_collection','From ServeHTTP to Gin middleware',['Gin','HTTP','source-walkthrough'],
         f"Every incoming request enters Engine.ServeHTTP in {cite('gin',gin)}. The engine refreshes its route trees once, checks a Context out of its pool and resets the writer and request state before dispatch.\n\n## Follow a request\n\nEngine.handleHTTPRequest in {cite('gin',dispatch)} reads the HTTP method and chooses the escaped, raw or normal URL path according to the engine configuration. During a successful route match, Context.Next in {cite('gin',mid)} advances through the handlers. When the call returns, ServeHTTP puts the Context back into the pool.\n\n## Reproduce the review\n\nOpen the linked file, find ServeHTTP, and compare the source call to Context.reset with its outgoing CALLS edge in the [Gin graph](/codesets/{app.id('gin')}/graph). Treat the full source branch as authoritative for optional redirects and error handling."),
        ('uuid_doc','runtime_collection','Reading UUID input without losing error information',['UUID','parsing','Go'],
         f"Parse in {cite('uuid',parse)} accepts the canonical UUID text as well as compact hexadecimal input and the supported prefixed or wrapped forms. Its length switch chooses a decoding path before individual hex bytes are checked.\n\n## Bytes at the boundary\n\nParseBytes in {cite('uuid',byteparse)} exposes the byte-oriented entry point. Both return a UUID and an error. Callers that accept external input can retain that error for the caller. MustParse has a different contract and panics when parsing fails.\n\n## Inspect the implementation\n\nSearch Parse and ParseBytes in the [UUID graph](/codesets/{app.id('uuid')}/graph), then compare the compact input branches in uuid.go. The upstream release used here is [google/uuid v1.6.0](https://github.com/google/uuid/tree/v1.6.0)."),
        ('random_doc','runtime_collection','Random UUIDs and the reader contract',['UUID','randomness','source-walkthrough'],
         f"NewRandom in {cite('uuid',random)} chooses the direct reader or the random pool. NewRandomFromReader fills 16 bytes using io.ReadFull and returns its error before setting the version and variant.\n\n## Inspect the bit assignments\n\nThe high nibble of byte 6 encodes version 4. The two high bits in byte 8 encode the variant. Compare these assignments with the text parsing branches in {cite('uuid',parse)}.\n\n## Use the graph\n\nLocate NewRandom from the [UUID graph](/codesets/{app.id('uuid')}/graph) and read its outgoing calls alongside version4.go."),
        ('graph_doc','review_collection','A reproducible graph review for two Go modules',['evidence','graph','review'],
         f"Both projects were analyzed by the running Code Scalpel workers. The Gin graph entry examined here is {cite('gin',gin)}. The UUID graph entry is {cite('uuid',parse)}. The position for each reference was read from the graph and checked against the stored source file.\n\n## Reading the counts\n\nThe live project catalogs reported {gstats['entities_total']:,} code entities for Gin and {ustat['entities_total']:,} for UUID. A view that includes layout nodes uses a different count. Open each code workspace to inspect the current catalog.\n\n## Review protocol\n\nResolve a fully qualified symbol, open its file at the reported line, compare the source to one graph edge, and retain an annotated example. Keep the package version next to the source evidence."),
    ]
    for key, coll, title, tags, body in docs:
        markdown = '# '+title+'\n\n'+body
        p = '/document-collections/'+app.id(coll)+'/documents'
        app.ensure(key,p,'documents',{'title':title},p,{'title':title,'tags':tags,'markdown':markdown,'content':plate_content(markdown)})
        app.once(key+'_publish',lambda k=key:app.api('/documents/'+app.id(k)+'/publish',{}))
    app.once('routing_pin',lambda:app.api('/documents/'+app.id('routing_doc')+'/pin',{'is_pinned':True}))
    diagrams = [
        ('gin_flow','gin','Gin request dispatch','mermaid','sequenceDiagram\n    participant C as HTTP caller\n    participant E as Engine\n    participant P as Context pool\n    participant H as Matched handlers\n    C->>E: ServeHTTP(w, req)\n    E->>P: Get Context\n    E->>E: Reset writer and Context\n    E->>H: handleHTTPRequest and Next\n    H-->>E: Handler chain returns\n    E->>P: Put Context',
         'The successful matched-route path through Gin v1.12.0, reconstructed from gin.go and context.go.'),
        ('gin_pool','gin','Gin context lifetime','d2','direction: right\npool: Context pool\nentry: Engine.ServeHTTP\nreset: Reset request state\ndispatch: Handle request\npool -> entry: Get\nentry -> reset\nreset -> dispatch\ndispatch -> pool: Put',
         'Context checkout and return in Engine.ServeHTTP. The diagram follows the lifetime of a request-scoped object.'),
        ('uuid_flow','uuid','UUID text decoding paths','plantuml','@startuml\nstart\n:Read input length;\nif (32 compact hex characters?) then (yes)\n  :Decode sixteen byte pairs;\nelse (other supported form)\n  :Normalize supported prefix or wrapper;\n  :Check canonical separators and hex digits;\nendif\n:Return UUID or decoding error;\nstop\n@enduml',
         'Two accepted parsing paths in google/uuid v1.6.0. Unsupported lengths and malformed hexadecimal input return an error.'),
        ('uuid_random','uuid','UUID v4 reader and pool','mermaid','flowchart LR\n  A[NewRandom] --> B{Pool enabled?}\n  B -->|No| C[NewRandomFromReader]\n  B -->|Yes| D[newRandomFromPool]\n  C --> E[Read 16 bytes]\n  E --> F[Set version and variant]\n  F --> G[Return UUID]',
         'Branches in version4.go. The reader path is expanded to show the order of reads and bit assignments.')]
    for key, proj, title, engine, src, about in diagrams:
        app.ensure(key,'/diagrams?page_size=100','items',{'name':title},'/diagrams',
                   {'name':title,'engine':engine,'source':src,'description':about,'tags':[{'tag':proj},{'tag':'source-review'}]})
        url='/diagrams/'+app.id(key)
        def publish(path=url):
            d=app.api(path)
            if not d.get('latest_version_no'):
                app.api(path+'/versions',{'title':'Source-verified diagram','template_body':d['source']})
                d=app.api(path)
            return app.api(path+'/publish',{'expected_version_no':d['latest_version_no']})
        app.once(key+'_publish',publish)
        binding='/projects/'+app.id(proj)+'/workspace/diagram-sets'
        def bind(path=binding,diagram=app.id(key)):
            exists=next((x for x in app.api(path).get('bindings') or [] if x.get('diagram_set_id')==diagram),None)
            return exists or app.api(path,{'diagram_set_id':diagram})
        app.once(key+'_binding',bind)
    return docs
