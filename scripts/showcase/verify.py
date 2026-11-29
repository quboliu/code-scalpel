"""Read the displayed records back through project APIs as the signed-in presenter."""
import json
import re
from urllib.parse import parse_qs, urlencode, urlsplit
from operations import until
from gallery import ART


def system_paradigm(app, key):
    project = app.id(key)
    base = '/projects/'+project
    url = '/paradigms/by-asset?'+urlencode({'asset_kind':'codeset','asset_id':project})
    def progress(response):
        if any(p.get('origin')=='system' for p in response['paradigms']):
            return 'done'
        return 'failed' if (response.get('extraction') or {}).get('status')=='failed' else 'wait'
    response = until(key+' system paradigm',lambda:app.api(url),progress,420)
    row = next(p for p in response['paradigms'] if p['origin']=='system')
    body = app.api('/paradigms/'+row['id'])['body_markdown']
    links = list(dict.fromkeys(re.findall(r'\[证据\]\(([^)]+)\)',body)))
    if len(re.findall(r'^## ',body,re.M))!=7 or not links:
        raise ValueError('Expected seven sections with evidence in '+key)
    files = {}
    def get_file(path):
        if path not in files:
            files[path] = app.api(base+'/space/content?'+urlencode({'path':path}))['content']
        if not files[path].strip():
            raise ValueError('Empty evidence file '+path)
        return files[path]
    sections=('需求定位','架构设计','数据设计','接口设计','测试策略','部署运维','工程过程','UIUX设计')
    for i,name in enumerate(sections,1):
        if 'reverse_design: true' not in get_file(f'逆向设计态/{i:02d}-{name}.md'):
            raise ValueError('Missing reverse-design source for '+name)
    for link in links:
        target=urlsplit(link)
        root='/codesets/'+project
        if target.scheme or target.netloc or target.path not in (root,root+'/graph',root+'/space'):
            raise ValueError('Unexpected system paradigm evidence URL: '+link)
        if target.path==root+'/space':
            get_file(parse_qs(target.query)['path'][0])
    return {'id':row['id'],'title':row['title'],'sources':len(sections),'evidence_links':len(links)}


def verify(app):
    checks=[]
    def check(key, value):
        if not value:
            raise ValueError('Showcase check failed: '+key)
        checks.append(key)
    for key in ('gin','uuid'):
        p='/projects/'+app.id(key)
        project=app.api(p)
        check(key+' catalog', project['stats']['entities_total']==app.items[key+'_source']['stats']['entities_total']>0)
        check(key+' bookmarks',len(app.api(p+'/graph/bookmarks')['items'])>=2)
        check(key+' source annotations',len(app.api(p+'/code-annotations')['items'])>=2)
        content=app.api(p+'/space/content?path=source-review.md')['content']
        check(key+' saved workspace links',all(point['file'] in content for point in app.items[key+'_source']['points']))
        for path in ('go.mod-review.md','test-strategy.md','ci-workflow.md'):
            note = app.api(p+'/space/content?path='+path)['content']
            check(key+' source evidence '+path, '/files?path=' in note and '&line=' in note)
        reverse = system_paradigm(app,key)
        app.record(key+'_system_paradigm',reverse)
        check(key+' system paradigm and evidence links',reverse['sources']==8 and reverse['evidence_links']>0)
        check(key+' stored diagrams',len(app.api(p+'/workspace/diagram-sets')['bindings'])>=2)
    for key in ('routing_doc','uuid_doc','random_doc','graph_doc','reading_go','reading_aosa','reading_ml'):
        row=app.api('/documents/'+app.id(key))
        check(key+' published body',row['published_revision_id'] and len(row['markdown'])>350)
    checks_public=set()
    for filter_ in ('doc','diagram','codeset','skill'):
        r=app.api('/market/assets?type='+filter_+'&page_size=100')
        checks_public.update(x['id'] for x in r['items'])
        check('market '+filter_,r['items'])
    for key in ('uuid','routing_doc','reading_aosa','plate_schema','plate_readiness'):
        check('market shows '+key,app.id(key) in checks_public)
    engines=[]
    for key,title,engine,description,src in ART:
        row=app.api('/diagrams/'+app.id('plate_'+key))
        check('gallery '+engine,row['source']==src and row['published_version_id'] and row['name']==title)
        engines.append(engine)
    for key in ('code_method','doc_method','diagram_method'):
        p='/paradigms/'+app.id(key)
        check(key+' linked and versioned',app.api(p+'/links')['links'] and app.api(p+'/versions')['versions'])
    nodes = {n['id']:n for n in app.api('/studio/nodes')['nodes']}
    for key in ('studio_note','studio_diagram'):
        check(key+' original folder',nodes[app.id(key)]['parent_id']==app.id('studio_folder'))
    for slug,_,engine,_,_ in ART:
        n = nodes[app.id('desk_'+slug)]
        draft = app.api('/diagrams/'+n['ref_id'])
        check('Studio working copy '+engine,n['parent_id']==app.id('desk_systems') and draft['engine']==engine and draft['source'])
    article = nodes[app.id('desk_prompt_caching')]
    saved = app.api('/documents/'+article['ref_id'])
    check('Studio and library share the published prompt caching article',bool(saved['published_revision_id']) and bool(saved['markdown']))
    check('studio handoff revision',app.api('/doc-creation/drafts/'+app.items['studio_note']['ref_id']+'/revisions')['revisions'])
    check('source review skill',any(s['id']==app.id('evidence_skill') for s in app.api('/agent/skills')['skills']))
    check('saved strategy skill replay',app.items['evidence_skill_result']['tools'] and app.api('/agent/sessions/'+app.items['evidence_skill_result']['id'])['status'] in ('completed','success','succeeded'))
    check('tool catalog',len(app.api('/agent/tools')['tools'])>0)
    check('active provider configuration',bool(app.api('/agent/providers')))
    check('scoped hook fired',app.api('/hooks/'+app.id('digest_hook')).get('last_triggered_at'))
    for k in ('health_routine','automation_routine'):
        check(k+' completed with output',any(r['id']==app.items[k+'_result']['id'] and r['status']=='success' and r.get('output_summary') for r in app.api('/routines/'+app.id(k)+'/runs')['runs']))
    check('saved agent tool trace',any(s.get('tool_name') for s in app.api('/agent/sessions/'+app.items['uuid_agent']['session_id']+'/steps')['steps']))
    check('Cody conversation',len(app.api('/cody/conversations/'+app.items['cody']['conversation_id'])['messages'])>=2)
    rows=app.api('/projects/'+app.id('uuid')+'/artifacts')['artifacts']
    artifact=next(x for x in rows if x['generation_run_id']==app.id('generation'))
    content=app.api('/artifacts/'+artifact['id']+'/content')
    check('generation output',bool(re.search(r'uuid',content.get('inline_content',''),re.I)) and len(content['inline_content'])>350)
    app.record('generated_artifact',{'id':artifact['id'],'characters':len(content['inline_content'])})
    receipt={'checks':checks,'engines':engines,'passed':True,'source_projects':{k:app.items[k+'_source']['stats']['entities_total'] for k in ('gin','uuid')},
             'articles':{k:{'document_id':app.id('reading_'+k),'words':app.items['reading_'+k+'_source']['words_including_examples']} for k in ('go','aosa','ml')}}
    (app.path.parent/'verified.json').write_text(json.dumps(receipt,indent=2)+'\n')
    print(f'{len(checks)} API readback checks passed across {len(engines)} diagram formats.')
