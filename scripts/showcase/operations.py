"""Exercise Agent, Skills, Cody, model-backed generation, routines and an owned event hook."""
import time


def until(label, read, classify, seconds=300):
    end=time.monotonic()+seconds
    while True:
        row=read()
        state=classify(row)
        if state=='done':
            return row
        if state=='failed':
            raise RuntimeError(f'{label} failed: {row.get("error_message") or row.get("error") or row.get("status")}')
        if time.monotonic()>=end:
            raise TimeoutError(label+' did not finish')
        time.sleep(2)


def status(row):
    value=row.get('status','')
    if value in ('success','completed','succeeded','ready'):
        return 'done'
    if value in ('failed','cancelled','canceled','error','timeout','skipped'):
        return 'failed'
    return 'wait'


def operations(app):
    prefix='/projects/'+app.id('uuid')
    prompt=('Use the code search tool to locate ParseBytes in the stored github.com/google/uuid source. '
            'Report its file and the exact declaration in English. Ground the answer in the tool result.')
    asked=app.once('uuid_agent',lambda:app.api(prefix+'/agent/ask',{'query':prompt}))
    cody=app.once('cody',lambda:app.api('/cody/chat',{'message':'I am walking through the Code Scalpel workspace. Give me a short checklist for comparing a named Go symbol with its source line and code graph.','page_context':'Code workspace review'}))
    diagram=app.api('/diagrams/'+app.id('uuid_flow'))
    run=app.once('generation',lambda:app.api(prefix+'/generation/runs',{
        'mode':'document','target_kind':'technical_document','diagram_set_id':diagram['id'],
        'diagram_set_version_id':diagram['published_version_id'],'reference_document_ids':[app.id('uuid_doc')],
        'source_job_id':app.id('uuid_job'),'output_language':'en',
        'request_config':{'goal':'Write a concise source-guided explanation of UUID text parsing. Name the file, symbols and return contract. Do not invent benchmarks.'}}))
    for key,handler,proj,name in [('health_routine','health_digest','gin','Go review workspace health digest'),('automation_routine','automation_digest','uuid','UUID review automation digest')]:
        app.ensure(key,'/routines','routines',{'name':name},'/routines',{'name':name,'description':'On-demand review of the real activities recorded in the local workspace.','kind':'handler','handler_key':handler,'project_id':app.id(proj),'params':{'window_hours':24},'schedule_kind':'interval','schedule_expr':'24h','repeat_times':1,'timezone':'UTC'})
    name='Record completion of the UUID review digest'
    app.ensure('digest_script','/scripts','scripts',{'name':name},'/scripts',{'name':name,'description':'Save a local activity entry when this review digest finishes.','visibility':'private','recipe':{'steps':[{'action':'notify','params':{'summary':'UUID workspace automation digest completed','details':{'source':'routine.run_finished'}}}]}})
    target=app.id('digest_script')
    app.ensure('digest_hook','/hooks','hooks',{'target_id':target,'event_type':'routine.run_finished'},'/hooks',{'event_type':'routine.run_finished','target':'script','target_id':target,'enabled':True,'filter':{'routine_id':app.id('automation_routine'),'project_id':app.id('uuid'),'status':'success'}})
    for key in ['health_routine','automation_routine']:
        base='/routines/'+app.id(key)
        started=app.once(key+'_run',lambda:app.api(base+'/trigger',{}))
        row=until(key,lambda:next((r for r in app.api(base+'/runs')['runs'] if r['id']==started['id']),{}),status)
        if not row.get('output_summary'):
            raise ValueError('Routine finished without a readable result: '+key)
        app.record(key+'_result',{'id':row['id'],'status':row['status'],'summary':row['output_summary']})
        app.once(key+'_pause',lambda:app.api(base,{'state':'paused'},method='PATCH'))
    session=until('UUID source lookup',lambda:app.api('/agent/sessions/'+asked['session_id']),status)
    steps=app.api('/agent/sessions/'+asked['session_id']+'/steps')['steps']
    if 'ParseBytes' not in session.get('result','') or 'uuid.go' not in session['result'] or not session.get('total_tool_calls'):
        raise ValueError('Agent response lacks source evidence')
    app.record('agent_result',{'id':asked['session_id'],'tools':[s['tool_name'] for s in steps if s.get('tool_name')],'answer':session['result']})
    app.once('evidence_skill',lambda:app.api('/agent/sessions/'+asked['session_id']+'/save-as-deck',{'name':'Locate a Go symbol with source evidence','slug':'source-review-go-symbol','description':'Replay the code lookup used to locate ParseBytes in google/uuid.'}))
    replay=app.once('evidence_skill_run',lambda:app.api(prefix+'/agent/run',{
        'skill':app.items['evidence_skill']['slug'],'goal':prompt,'output_language':'en'}))
    replay_result=until('Saved skill replay',lambda:app.api('/agent/sessions/'+replay['session_id']),status)
    replay_steps=app.api('/agent/sessions/'+replay['session_id']+'/steps')['steps']
    tool_names=[step['tool_name'] for step in replay_steps if step.get('tool_name')]
    if not replay_result.get('result') or not tool_names:
        raise ValueError('Saved skill replay finished without a result or tool trace')
    app.record('evidence_skill_result',{'id':replay['session_id'],'status':replay_result['status'],'tools':tool_names})
    conv=until('Cody conversation',lambda:app.api('/cody/conversations/'+cody['conversation_id']),lambda r:'done' if any(x.get('role')=='assistant' and x.get('content') for x in r.get('messages') or []) else 'wait')
    app.record('cody_result',{'id':cody['conversation_id'],'messages':len(conv['messages'])})
    result=until('Source-grounded generation',lambda:app.api('/generation/runs/'+run['id']),status,600)
    app.record('generation_result',{'id':result['id'],'status':result['status'],'model':result.get('model_name'),'project_id':result['project_id']})
    until('Owned routine hook',lambda:app.api('/hooks/'+app.id('digest_hook')),lambda r:'done' if r.get('last_triggered_at') else 'wait',120)
