"""Create traceable review notes, Studio working drafts, and versioned paradigms."""
from client import plate_content
from library import code_link
from source_reviews import source_reviews


def workspace(app):
    for key, doc, diagram in [('gin','routing_doc','gin_flow'),('uuid','uuid_doc','uuid_flow')]:
        base='/projects/'+app.id(key)
        source_reviews(app, key)
        points=app.items[key+'_source']['points']
        for point in points[:2]:
            tag=key+'_'+point['name']
            note=f"The {point['name']} entry in {point['file']} starts on line {point['line']}. It is the source location used in the linked walkthrough."
            app.once(tag+'_bookmark', lambda p=point,n=note:app.api(base+'/graph/bookmarks',{'node_qname':p['qualified_name'],'label':p['name']+' source review','tags':['source-review',key],'notes':n}))
            def annotation(p=point,n=note):
                return app.api(base+'/code-annotations',{'file_path':p['file'],'start_line':p['line'],'end_line':p['line'],'body_markdown':n+f" [Read the review](/doc-collections/{app.id(doc)})"})
            app.once(tag+'_annotation',annotation)
        title='Gin request lifecycle' if key=='gin' else 'UUID parse and generate'
        note=f"# {title}\n\nThe evidence for this review comes from the stored source archive and its current code graph.\n\n"
        note+='\n\n'.join(f"[{p['file']}:{p['line']}]({code_link(app,key,p)}) — {p['signature']}" for p in points)
        note+=f"\n\n[Read the walkthrough](/doc-collections/{app.id(doc)}) and [open the diagram](/diagram-sets/{app.id(diagram)})."
        app.once(key+'_space',lambda:app.api(base+'/space/items',{'path':'source-review.md','item_type':'file','visibility':'project','content':note,'change_summary':'Record verified source locations and links to the review.'}))
        app.once(key+'_memory',lambda:app.api(base+'/agent/memory',{'type':'entity_note','title':title+' evidence','content':note,'tags':['source-review',key]}))
    app.ensure('studio_folder','/studio/nodes','nodes',{'name':'Source review desk','kind':'folder'},'/studio/folders',{'name':'Source review desk'})
    for key,kind,title,body in [
        ('studio_note','document','Reviewer handoff for Go source tours',
         f"# Reviewer handoff\n\nStart with [Gin dispatch](/doc-collections/{app.id('routing_doc')}) and [UUID input handling](/doc-collections/{app.id('uuid_doc')}). Both use pinned release archives. Each source link was checked against the corresponding code graph.\n\n## Live review\n\nInspect the annotated lines and bookmarks. Reopen the matching diagram to explain the control flow. The versioned paradigms list the review steps used across both projects."),
        ('studio_diagram','diagram','From source evidence to a review artifact',
         'flowchart TD\n  A[Pinned Go release] --> B[Source archive]\n  B --> C[Analysis job]\n  C --> D[Typed graph]\n  D --> E[Verified source lines]\n  E --> F[Review note]\n  E --> G[Published diagram]')]:
        def make_node(k=kind,t=title):
            fields={'parent_id':app.id('studio_folder'),'kind':k,'name':t}
            if k=='diagram':
                fields['engine']='mermaid'
            return app.api('/studio/drafts',fields)
        node=app.once(key,make_node)
        if kind=='document':
            path='/doc-creation/drafts/'+node['ref_id']
            app.once(key+'_body',lambda:app.api(path,{'title':title,'markdown':body,'content':plate_content(body),'summary':'Add the checked file references and review order.'},method='PATCH'))
            thread=app.once('review_thread',lambda:app.api(path+'/comments',{'body':'Review checkpoint: compare the linked source lines with the graph before publishing the walkthrough.','anchor_type':'document'}))
            app.once('review_reply',lambda:app.api('/doc-creation/comments/'+thread['id']+'/replies',{'body':'Checked the source links against the stored Gin and UUID releases.'}))
            app.once('draft_scan',lambda:app.api(path+'/dlp-scan',{}))
        else:
            app.once(key+'_body',lambda:app.api('/diagrams/'+node['ref_id'],{'source':body,'description':'The trace from release input to evidence-backed project artifacts.'},method='PATCH'))
    label='Source verified'
    app.ensure('studio_label','/studio/labels','labels',{'name':label},'/studio/labels',{'name':label,'color':'#147D73'})
    for kind,asset in [('doc','routing_doc'),('doc','uuid_doc'),('diagram','gin_flow'),('diagram','uuid_flow')]:
        app.once('label_'+asset,lambda:app.api('/studio/labels/'+app.id('studio_label')+'/attach',{'asset_type':kind,'asset_id':app.id(asset)}))
    for key,kind,title,asset,about,body in [
        ('code_method','codeset','Verify a source location against the code graph','gin','A reusable source-reading procedure across pinned releases.','Resolve a fully qualified function or method, read its stored file at the reported line, and check one outgoing call against the source. Record a bookmark and a line annotation on the verified symbol.'),
        ('doc_method','document','Write a traceable source walkthrough','routing_doc','How to turn observed source behavior into an engineering handoff.','Name the specific release and entry point. Describe the successful path separately from alternate branches. Attach a source line to each claim and retain a question the next reviewer can verify.'),
        ('diagram_method','diagram','Draw a source-backed control-flow diagram','gin_flow','A review standard for diagrams that refer to actual functions.','Use a symbol or external actor for every node. Trace one concrete path through the source. Identify branch conditions, show the return where it matters and link each diagram to its code project.')]:
        entry={'target_kind':kind,'title':title,'summary':about,'body_markdown':'# '+title+'\n\n'+body,'applicability':'During review of pinned Go source and its derived material.','asset_links':[{'asset_kind':kind,'id':app.id(asset)}]}
        if kind=='diagram':
            entry['engine']='mermaid'
        app.ensure(key,'/paradigms','paradigms',{'title':title},'/paradigms',entry)
        app.once(key+'_version',lambda:app.api('/paradigms/'+app.id(key)+'/versions',{'label':'Verified on the source review'}))

    goal='Compare the public Parse and ParseBytes entry points against uuid.go, state their return contracts, and cite source lines in a short review.'
    app.ensure('review_preset','/doc-creation/presets','presets',{'name':'Source-grounded Go review'},'/doc-creation/presets',{'name':'Source-grounded Go review','description':'Reuse the source-review plan with a real, analyzed Go module.','goal':goal,'output_language':'en','source_project_ids':[app.id('uuid')],'tags':['review','Go']})
    app.once('review_plan',lambda:app.api('/doc-creation/presets/'+app.id('review_preset')+'/use',{'target_document_id':app.items['studio_note']['ref_id']}))
    app.once('local_market_codeset',lambda:app.api('/projects/'+app.id('uuid'),{'visibility':'public'},method='PUT'))
