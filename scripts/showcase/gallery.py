"""Independent diagrams authored in the seven source formats the library supports."""
import json
from xml.etree.ElementTree import Element, SubElement, tostring


def little_law():
    elements=[]
    def shape(kind, x,y,w,h,colour,fill='transparent',text=None):
        i=len(elements)+1
        el={'id':'law-'+str(i),'type':kind,'x':x,'y':y,'width':w,'height':h,'angle':0,
            'strokeColor':colour,'backgroundColor':fill,'fillStyle':'solid','strokeWidth':2,
            'strokeStyle':'solid','roughness':1,'opacity':100,'groupIds':[],'frameId':None,
            'roundness':{'type':3} if kind=='rectangle' else None,'seed':201+i,'version':1,
            'versionNonce':418+i,'isDeleted':False,'boundElements':[],'link':None,'locked':False}
        if text is not None:
            el.update(text=text,originalText=text,fontSize=h/1.25,fontFamily=1,textAlign='left',verticalAlign='top',lineHeight=1.25,baseline=h*.8,containerId=None,autoResize=True)
        elements.append(el)
    shape('text',24,12,610,40,'#17394a',text="Little's law")
    shape('text',26,64,660,24,'#42526a',text='Long-run averages in a stable queue')
    for x,label,caption,color in [(24,'L','Work in the system','#d0ebff'),(268,'λ','Arrivals per unit time','#c3fae8'),(512,'W','Time in the system','#ffec99')]:
        shape('rectangle',x,119,196,142,'#365369',color)
        shape('text',x+18,136,92,56,'#1d3549',text=label)
        shape('text',x+12,213,172,16,'#243c4c',text=caption)
    shape('text',230,165,30,29,'#42656e',text='=')
    shape('text',475,165,28,29,'#42656e',text='×')
    shape('text',27,304,650,21,'#42526a',text='Use the same system boundary and time unit for all three terms.')
    return json.dumps({'type':'excalidraw','version':2,'source':'Code Scalpel','elements':elements,
                       'appState':{'viewBackgroundColor':'#fffdf7','gridSize':None},'files':{}},ensure_ascii=False)


def readiness():
    model=Element('mxGraphModel',{'grid':'0','page':'0'})
    root=SubElement(model,'root')
    SubElement(root,'mxCell',{'id':'0'})
    SubElement(root,'mxCell',{'id':'1','parent':'0'})
    def box(id_,name,x,y,w,h,colour,style='rounded=1'):
        c=SubElement(root,'mxCell',id=id_,parent='1',value=name,vertex='1',style=f'{style};whiteSpace=wrap;html=0;arcSize=16;fillColor={colour};strokeColor=#435b70;fontColor=#163345;fontSize=17;spacing=8;')
        SubElement(c,'mxGeometry',{'x':str(x),'y':str(y),'width':str(w),'height':str(h),'as':'geometry'})
    box('old','Existing ready pods',20,88,165,68,'#dceafe')
    box('new','Start replacement',254,20,165,66,'#d7f2e7')
    box('probe','Readiness passes?',256,136,170,92,'#fff0bb','rhombus')
    box('live','Receive traffic',502,146,155,66,'#d7f2e7')
    box('drain','Drain old pods',502,38,155,61,'#e8e3fa')
    def edge(i,a,b,label=''):
        c=SubElement(root,'mxCell',id=i,parent='1',source=a,target=b,value=label,edge='1',style='edgeStyle=orthogonalEdgeStyle;rounded=1;endArrow=block;strokeColor=#436174;strokeWidth=2;fontSize=14;labelBackgroundColor=#ffffff;')
        SubElement(c,'mxGeometry',{'relative':'1','as':'geometry'})
    edge('e1','old','new');edge('e2','new','probe');edge('e3','probe','live','ready');edge('e4','live','drain')
    return tostring(model,encoding='unicode')


ART = [
 ('dag','A build graph with a shared dependency','graphviz',
  'One shared library feeds two packages. The test and package targets can progress independently after their prerequisites finish.',
  '''digraph Build {
    graph [bgcolor="#f7fafc", rankdir=LR, pad=".35", nodesep=".55", ranksep=".65"];
    node [shape=box, style="rounded,filled", fontname="Helvetica", fontsize=15, margin=".18,.15", color="#31546a", fontcolor="#173846", penwidth=1.6];
    edge [color="#527181", arrowsize=.75, penwidth=1.6];
    core [label="Shared library",fillcolor="#c3e8ed"];
    cli [label="Command-line client",fillcolor="#e6e3fb"]; api [label="Service API",fillcolor="#e6e3fb"];
    test [label="Integration tests",fillcolor="#feebc1"]; pkg [label="Release archive",fillcolor="#cdecd8"];
    core -> {cli api}; {cli api} -> test; {cli api} -> pkg;
}'''),
 ('schema','Expand and contract a schema','mermaid',
  'A compatible rollout that lets old and new application versions coexist. Remove the legacy field only after consumers have switched.',
  '''flowchart LR
    A([Expand schema]) --> B[Write both forms] --> C[Backfill old rows]
    C --> D{Checks agree?}
    D -->|yes| E[Switch reads] --> F([Retire old field])
    D -->|no| C
    classDef start fill:#cfeced,stroke:#287678,color:#103f45;
    classDef work fill:#e7edfc,stroke:#536fb4,color:#243e6b;
    classDef gate fill:#fff0c9,stroke:#a37a2b,color:#604415;
    class A,F start;class B,C,E work;class D gate;'''),
 ('cdn','Inside a CDN cache miss','d2',
  'A cache hit returns from the edge. On a cache miss the edge fetches from the origin and may store the response according to cache policy.',
  '''direction: right
client: Browser {style.fill: "#d6e9fe"}
edge: Edge cache {shape: cylinder; style.fill: "#c8e9db"}
origin: Origin service {style.fill: "#fbe8c0"}
client -> edge: Request
edge -> client: Cached response
edge -> origin: Miss
origin -> edge: Response and cache policy'''),
 ('etag','A conditional GET with an entity tag','plantuml',
  'A client stores a representation and its ETag. When the selected representation still matches, the server can return 304 without a response body.',
  '''@startuml
skinparam backgroundColor #FAFCFD
skinparam shadowing false
skinparam sequenceArrowColor #376879
skinparam participantBackgroundColor #D4EDE5
skinparam participantBorderColor #377B72
skinparam sequenceLifeLineBorderColor #86A2A7
actor Client
participant "HTTP server" as Server
Client -> Server: GET /article
Server --> Client: 200 OK, ETag and content
Client -> Server: GET /article with If-None-Match
alt Validator matches
  Server --> Client: 304 Not Modified
else Representation changed
  Server --> Client: 200 OK, new ETag and content
end
@enduml'''),
 ('consistency','How consistency guarantees differ','markmap',
  'A reading map for contrasting real-time order, a global operation order, and convergence when updates stop.',
  '''# Consistency guarantees
## Linearizability
### Each operation appears atomic
### Real-time ordering is preserved
## Sequential consistency
### One shared operation order
### Each client's program order is preserved
## Eventual consistency
### Replicas may temporarily diverge
### Replicas converge when updates cease
## Compare with one question
### Which histories can your client observe?'''),
 ('little','Little’s law on a whiteboard','excalidraw',
  'The queueing identity L = λW with its units and steady-state interpretation. An editable whiteboard drawing.',little_law()),
 ('readiness','A rolling update and its readiness gate','drawio',
  'An editable deployment schematic. Readiness gates new traffic while the old replicas keep serving through the transition.',readiness()),
]


def gallery(app):
    for slug,title,engine,desc,src in ART:
        key='plate_'+slug
        app.ensure(key,'/diagrams?page_size=100','items',{'name':title},'/diagrams',{'name':title,'engine':engine,'source':src,'description':desc,'tags':[{'tag':'systems-atlas'},{'tag':engine}]})
        base='/diagrams/'+app.id(key)
        def publish():
            row=app.api(base)
            if not row.get('latest_version_no'):
                app.api(base+'/versions',{'title':'Gallery edition','template_body':src})
                row=app.api(base)
            return app.api(base+'/publish',{'expected_version_no':row['latest_version_no']})
        app.once(key+'_publish',publish)
        if app.api(base).get('source')!=src:
            raise ValueError('Published diagram source did not round-trip: '+title)
