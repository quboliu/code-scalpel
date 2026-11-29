/* Verify the authorized edition from a fresh browser session in both normal readers. */
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto')
const b=path.join(process.env.CS_BUILD_ROOT || path.join(require('node:os').homedir(),'BUILD'),'projs/code-scalpel')
const state=process.env.SHOWCASE_STATE_DIR || path.join(b,'verification/showcase')
const out=process.env.SHOWCASE_EVIDENCE || path.join(state,'studio-browser')
fs.mkdirSync(out,{recursive:true})
const {chromium}=require(require.resolve('playwright',{paths:[process.env.SHOWCASE_NODE_MODULES || path.resolve(__dirname,'../../frontend')]}))
const display=JSON.parse(fs.readFileSync(path.join(state,'showcase.json'))).items
const original=JSON.parse(fs.readFileSync(path.join(state,'articles/ngrok-prompt-caching.audit.json')))
const cfg=Object.fromEntries(fs.readFileSync(process.env.SHOWCASE_ACCESS || path.join(b,'secrets/access.txt'),'utf8').split('\n').filter(x=>x.includes(': ')).map(x=>{const i=x.indexOf(': ');return [x.slice(0,i),x.slice(i+2)]}))
const origin=cfg.URL, doc=display.desk_prompt_caching
const normalized=t=>t.normalize('NFKC').replace(/\s+/g,'').replace(/\u200b/g,'')
const sha=t=>crypto.createHash('sha256').update(t).digest('hex')
async function run(){
 const browser=await chromium.launch()
 const data={views:{},assets:[],engines:[]}
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:920},locale:'zh-CN'})
  await ctx.addCookies([{name:'cs_lang',value:'zh',url:origin}])
  const p=await ctx.newPage()
  const errors=[]; p.on('pageerror',e=>errors.push(e.message))
  const go=url=>p.goto(origin+url,{waitUntil:'domcontentloaded',timeout:90000})
  await go('/login?redirect=/studio')
  await p.locator('input[autocomplete=username]').fill(cfg.Username)
  await p.locator('input[type=password]').fill(cfg.Password)
  await p.locator('form button[type=submit]').click()
  await p.waitForURL('**/studio',{waitUntil:'domcontentloaded',timeout:60000})
  const tree=p.getByRole('tree')
  await tree.getByText('Source review desk',{exact:true}).waitFor()
  const recent=p.getByTestId('studio-recent-files')
  await recent.getByRole('button').first().waitFor()
  if(await recent.getByRole('button').count()!==4)throw Error('Expected four real recent materials on the Studio landing page')
  await p.screenshot({path:out+'/studio-landing.png'})
  await recent.getByRole('button').first().click()
  await p.getByTestId('studio-selected-path').waitFor()
  data.landingOpensFile=true
  const nodes=(await (await ctx.request.get(origin+'/api/cs/studio/nodes')).json()).nodes
  data.counts=Object.fromEntries(['folder','document','diagram'].map(k=>[k,nodes.filter(n=>n.kind===k).length]))
  const search=p.getByPlaceholder('搜索文件...')
  await search.fill('review')
  await tree.getByText('Reviewer handoff for Go source tours',{exact:false}).waitFor()
  if(!await tree.getByText('From source evidence to a review artifact',{exact:false}).count())throw Error('Second matching sibling missing')
  data.siblingSearch=true
  await search.fill('')
  await go('/studio?doc='+display.desk_guide.id)
  await p.getByRole('tab',{name:'阅读',exact:true}).click()
  await p.getByRole('heading',{name:'工作室导览',exact:true}).waitFor()
  for(const id of ['desk_sources','desk_systems','desk_agents','desk_readings']){
    const folder=tree.locator('[data-node-id="'+display[id].id+'"]')
    await folder.click()
  }
  await p.getByTestId('studio-tree-totals').filter({hasText:data.counts.document+data.counts.diagram+' 个文件 · '+data.counts.folder+' 个文件夹'}).waitFor()
  const send=p.getByRole('button',{name:'发送',exact:true})
  await send.click({trial:true,timeout:8000})
  await p.getByTestId('studio-help-button').click()
  await p.getByRole('dialog').waitFor({state:'visible'})
  await p.keyboard.press('Escape')
  await p.getByRole('dialog').waitFor({state:'hidden'})
  data.sendAndHelpReachable=true
  await p.screenshot({path:out+'/studio.png'})
  async function reader(view, suffix){
   await go(suffix)
   if(view==='studio') await p.getByRole('tab',{name:'阅读',exact:true}).click()
   await p.getByRole('heading',{name:original.title,exact:true}).last().waitFor({timeout:65000})
   const scope=p.locator('.hf-markdown').filter({has:p.locator('h1')}).last()
   await scope.locator('.katex-display').first().waitFor({timeout:35000})
   const content=await scope.evaluate(n=>({
     text:n.textContent,
     imgs:[...n.querySelectorAll('img')].map(e=>e.getAttribute('src')),
     links:[...n.querySelectorAll('a')].map(a=>a.getAttribute('href')),
     math:[...n.querySelectorAll('.katex-display annotation')].map(a=>a.textContent),
     mathErrors:n.querySelectorAll('.katex-error').length,
     codes:[...n.querySelectorAll('pre code')].map(e=>{
       const lines=e.querySelectorAll('.markdown-code-line');return lines.length?[...lines].map(l=>l.textContent).join('\n'):e.textContent
     }),
     inline:[...n.querySelectorAll('code')].filter(e=>!e.closest('pre')).map(e=>e.textContent)
   }))
   const canonical=normalized(content.text),missing=original.prose.filter(t=>!canonical.includes(normalized(t)))
   const badCaptions=original.captions.filter(t=>!canonical.includes(normalized(t)))
   const badMath=original.equations.filter((e,i)=>content.math[i]!==e.latex)
   const badInline=original.inline_code.filter(t=>!content.inline.some(c=>normalized(c)===normalized(t)))
   const codeHashes=content.codes.map(x=>sha(x)),badCode=original.code.filter((x,i)=>x.sha256!==codeHashes[i])
   const missingAssets=original.files.filter(f=>![...content.links,...content.imgs].includes('/showcase-readings/ngrok-prompt-caching/'+f.file))
   data.views[view]={prose:original.prose.length,missingProse:missing.length,math:content.math.length,badMath:badMath.length,mathErrors:content.mathErrors,captions:original.captions.length,badCaptions:badCaptions.length,codes:content.codes.length,badCode:badCode.length,inline:original.inline_code.length,badInline:badInline.length,images:content.imgs.length,missingAssets:missingAssets.length}
   fs.writeFileSync(path.join(out,view+'-diagnostic.json'),JSON.stringify({missing,badCaptions,badInline,badMath:badMath.map(x=>x.title),codeLengths:content.codes.map(c=>[c.length,c.slice(-5)]),codeHashes,missingAssets:missingAssets.map(f=>f.file)},null,2))
   await scope.locator('img[src$="/queries.webp"]').scrollIntoViewIfNeeded()
   await scope.locator('img[src$="/queries.webp"]').evaluate(img=>img.decode())
   await p.screenshot({path:out+'/'+view+'-matrix.png'})
   if(missing.length || badCaptions.length || badMath.length || content.mathErrors || badCode.length || badInline.length || missingAssets.length || content.codes.length!==original.code.length || content.math.length!==original.equations.length) throw Error('Source comparison failed in '+view)
   return scope
  }
  await reader('studio','/studio?doc='+doc.id)
  await reader('library','/doc-collections/'+doc.ref_id)
  await go('/doc-collections')
  await p.getByText(original.title,{exact:true}).first().waitFor()
  data.inLibraryList=true
  const sourceBase=origin+'/showcase-readings/ngrok-prompt-caching/'
  for(const f of original.files){
    const response=await ctx.request.get(sourceBase+f.file)
    if(response.status()!==200 || sha(await response.body())!==f.sha256)throw Error('Damaged image '+f.file)
    data.assets.push(f.file)
  }
  // Check file selection and actual rendering on the normal Studio canvas.
  for(const [key,engine] of [['desk_dag','graphviz'],['desk_schema','mermaid'],['desk_cdn','d2'],['desk_etag','plantuml'],['desk_consistency','markmap'],['desk_little','excalidraw'],['desk_readiness','drawio']]){
    await go('/studio?doc='+display[key].id)
    await p.getByTestId('studio-selected-path').waitFor({timeout:30000})
    const selected=await p.getByTestId('studio-selected-path').getAttribute('data-selected-id')
    if(selected!==display[key].id)throw Error('Wrong opened Studio asset '+key)
    const preview=p.getByRole('tab',{name:'预览',exact:true}); if(await preview.count()) await preview.click()
    const surface=p.getByRole('tabpanel').first()
    if(engine==='drawio'){
      const frame=surface.frameLocator('iframe.diagrams-iframe')
      await frame.locator('svg').getByText('Existing ready pods',{exact:false}).first().waitFor({state:'attached',timeout:45000})
    } else if(engine==='excalidraw'){
      await p.waitForFunction(()=>{
        const canvas=document.querySelector('[role=tabpanel] canvas.static')
        const ctx=canvas?.getContext('2d')
        if(!ctx || !canvas.width || !canvas.height)return false
        const {data}=ctx.getImageData(0,0,canvas.width,canvas.height)
        let chromatic=0
        for(let i=0;i<data.length;i+=16) if(data[i+3] && Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2])>18) chromatic++
        return chromatic>50
      },null,{timeout:45000})
    } else {
      const label={graphviz:'Shared library',mermaid:'Expand schema',d2:'Edge cache',plantuml:'HTTP server',markmap:'Real-time ordering is preserved'}[engine]
      await surface.locator('svg').getByText(label,{exact:true}).first().waitFor({state:'attached',timeout:45000})
    }
    data.engines.push(engine)
  }
  const mobile=await browser.newContext({viewport:{width:390,height:844},storageState:await ctx.storageState(),locale:'zh-CN'})
  const mp=await mobile.newPage()
  await mp.goto(origin+'/doc-collections/'+doc.ref_id,{waitUntil:'domcontentloaded',timeout:85000})
  const m=mp.locator('.hf-markdown .katex-display').nth(2)
  await m.scrollIntoViewIfNeeded()
  const box=await mp.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));data.mobile=box
  await mp.screenshot({path:out+'/mobile-math.png'})
  data.mobile.formulaScroll=await m.evaluate(n=>{
    const range=n.scrollWidth-n.clientWidth
    n.scrollLeft=range
    return {range,reached:n.scrollLeft}
  })
  if(data.mobile.formulaScroll.reached+1<data.mobile.formulaScroll.range)throw Error('Mobile formula cannot scroll to its last column')
  data.browserErrors=errors
  if(box.scroll>box.w || errors.length) throw Error('Mobile layout or browser error')
 }finally{
  fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(data,null,2))
  console.log(JSON.stringify({counts:data.counts,views:data.views,assets:data.assets.length,engines:data.engines,mobile:data.mobile,errors:data.browserErrors}).slice(0,1300))
  await browser.close()
 }
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
