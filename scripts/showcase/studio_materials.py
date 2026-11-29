"""Seed editable personal assets from actual articles, indexed files and recorded runs."""
from client import checksum
from gallery import ART
from library import code_link


def folder(app, key, name):
    return app.ensure(key, '/studio/nodes', 'nodes', {'kind':'folder', 'name':name, 'parent_id':None},
                      '/studio/folders', {'name':name})['id']


def asset(app, key, parent, name, body, engine=None, description=None):
    """Recover incomplete creates, but keep a presenter's edits on every subsequent import."""
    kind = 'diagram' if engine else 'document'
    if key not in app.items:
        nodes = app.api('/studio/nodes')['nodes'] or []
        match = {'name':name, 'kind':kind, 'parent_id':parent}
        node = next((n for n in nodes if all(n.get(k)==v for k,v in match.items())), None)
        if node is None:
            node = app.api('/studio/drafts', {**match, **({'engine':engine} if engine else {})})
        app.record(key, {k:node[k] for k in ('id','ref_id')})
    ref = app.items[key]['ref_id']
    path = '/diagrams/'+ref if engine else '/documents/'+ref
    field = 'source' if engine else 'markdown'
    receipt = key+'_edition'
    if receipt not in app.items:
        stored = app.api(path).get(field) or ''
        if not stored:
            if engine:
                app.api(path, {'source':body,'description':description or name}, method='PATCH')
            else:
                # Both Studio and the library read this document's Markdown.
                app.api(path, {'markdown':body}, method='PATCH')
            stored = app.api(path)[field]
        if stored != body:
            raise ValueError('An existing nonempty draft differs from the import: '+name)
        app.record(receipt, {'sha256':checksum(body.encode()), 'kind':kind, 'engine':engine})
    return app.items[key]


def studio_materials(app):
    sources = folder(app,'desk_sources','源码走读 · Go')
    systems = folder(app,'desk_systems','系统设计 · 可编辑图集')
    reading = folder(app,'desk_readings','工程阅读 · 长文')
    agents = folder(app,'desk_agents','Agent 开发 · 运行证据')
    for slug,title,engine,desc,src in ART:
        published = app.api('/diagrams/'+app.id('plate_'+slug))
        asset(app,'desk_'+slug,systems,title,published['source'],engine,desc)
    for key, folder_id in [('routing_doc',sources),('uuid_doc',sources),('random_doc',sources),
                           ('graph_doc',agents),('reading_go',reading),('reading_aosa',reading),('reading_ml',reading)]:
        doc = app.api('/documents/'+app.id(key))
        asset(app,'desk_'+key,folder_id,doc['title'],doc['markdown'])
    for key,diagram,folder_id in [('gin','gin_flow',sources),('uuid','uuid_flow',sources)]:
        row = app.api('/diagrams/'+app.id(diagram))
        asset(app,'desk_flow_'+key,folder_id,row['name'],row['source'],row['engine'],row.get('description'))
    run = app.items['evidence_skill_result']
    if run['status'] != 'success' or not run['tools']:
        raise ValueError('Studio evidence requires a completed source-reading skill run')
    p = app.items['uuid_source']['points'][1]
    diagram = ['flowchart LR', '  request([Source review request])']
    upstream='request'
    for i,tool in enumerate(run['tools']):
        node='t'+str(i)
        diagram.append('  '+upstream+' --> '+node+'["'+tool+'"]')
        upstream=node
    diagram.append('  '+upstream+' --> result([Skill completed])')
    asset(app,'desk_tool_trace',agents,'源码 Agent 的工具调用轨迹','\n'.join(diagram),'mermaid',
          'Generated from the ordered tool calls in a successful saved skill run.')
    trace = ('# 源码 Agent 怎样定位 ParseBytes\n\n'
             '这次演示使用已索引的 google/uuid v1.6.0。走读时可以先给出一个函数名，再对照工具执行记录与源码。\n\n'
             '| 顺序 | 已执行的工具 |\n| --- | --- |\n'
             +'\n'.join('| '+str(i)+' | `'+name+'` |' for i,name in enumerate(run['tools'],1))+
             '\n\n执行结果为 `'+run['status']+'`。记录编号为 `'+run['id']+'`。\n\n'
             '## 对照实现\n\n[打开 '+p['file']+' 第 '+str(p['line'])+' 行]('+code_link(app,'uuid',p)+
             ')，查看字节输入如何进入解析分支，再与 [UUID 走读](/doc-collections/'+app.id('uuid_doc')+
             ') 对照。工具轨迹记录实际调用次序，函数的行为以链接中的版本为准。')
    asset(app,'desk_agent_run',agents,'一次成功的源码 Agent 走读',trace)
    def link(key,label):
        return '['+label+'](/studio?doc='+app.id(key)+')'
    guide = ('# 工作室导览\n\n'
             '## 追一次 Agent 调用\n\n'+link('desk_agent_run','阅读实际运行记录')+'，再打开'+link('desk_tool_trace','工具调用图')+'。'
             '两份素材取自同一次完成的工具执行。\n\n'
             '## 对照源码和图\n\n从 '+link('desk_routing_doc','Gin 请求入口')+' 进入 ServeHTTP，沿着源码链接找到实际行号。'
             '打开 '+link('desk_flow_gin','Gin 流程图')+' 可以修改节点和连线。UUID 的解析与随机数生成有独立的走读稿。\n\n'
             '## 读长文\n\n'+link('desk_reading_go','Go 流水线')+'、'+link('desk_reading_aosa','异步爬虫')+' 和 '+
             link('desk_reading_ml','机器学习工程规则')+' 均保留出处、署名和正文。\n\n'
             '## 在图上改一个决定\n\n'+link('desk_cdn','D2 边缘缓存')+' 适合解释缓存未命中。'
             +link('desk_etag','PlantUML 条件请求')+' 展示同一资源的两种响应。'
             +link('desk_readiness','draw.io 就绪门控')+' 与 '+link('desk_little','Excalidraw 排队白板')+' 可以直接编辑图形。')
    return asset(app,'desk_guide',None,'工作室导览 · 从源码到运行证据',guide)
