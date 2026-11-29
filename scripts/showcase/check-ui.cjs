const fs = require('fs')
const {createRequire} = require('module')
const cli = createRequire('/home/mermaidcli/node_modules/@mermaid-js/mermaid-cli/src/cli.js')
const puppeteer = cli('puppeteer')
const settings = Object.fromEntries(fs.readFileSync('/run/showcase-access','utf8').trim().split('\n').map(line => {
    const split = line.indexOf(': ')
    return [line.slice(0,split),line.slice(split+2)]
}))
const origin=settings.URL
const items=JSON.parse(fs.readFileSync('/evidence/showcase.json')).items
const gallery={dag:'graphviz',schema:'mermaid',cdn:'d2',etag:'plantuml',consistency:'markmap',little:'excalidraw',readiness:'drawio'}
const checks=[]
const bad=[]
const errors=[]
const failed=[]
const options={waitUntil:'domcontentloaded',timeout:45000}

async function main() {
    const browser = await puppeteer.launch({executablePath:'/usr/bin/chromium-browser',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
    const page=await browser.newPage()
    await page.setViewport({width:1440,height:1020,deviceScaleFactor:1})
    await page.setExtraHTTPHeaders({'Accept-Language':'en-US,en;q=0.9'})
    page.on('pageerror', e=>errors.push({path:new URL(page.url()).pathname,message:e.message.slice(0,200)}))
    page.on('response', r=>{if(r.status()>=400 && r.url().startsWith(origin+'/')) bad.push({path:new URL(r.url()).pathname,status:r.status()})})
    const test=async (name,fn)=>{
        try { await fn(); checks.push(name) }
        catch(e) {
            failed.push({name,error:String(e.message).slice(0,175),path:new URL(page.url()).pathname,
                visible:await page.evaluate(()=>document.body.innerText.slice(-1200)).catch(()=>'' )})
        }
    }
    const visit=async(path,any)=>{
        await page.goto(origin+path,options)
        await page.waitForFunction(texts=>texts.some(t=>document.body.innerText.toLowerCase().includes(t.toLowerCase())),{timeout:18000},any)
        if(new URL(page.url()).pathname==='/login') throw Error('Session returned to login')
    }
    try {
        for (const width of [1440, 390]) {
            await page.setViewport({width,height:width===390?844:1020,deviceScaleFactor:1})
            await page.goto(origin+'/',options)
            for (const name of ['architecture','graph','studio','diagrams','skills']) {
                await test('public home '+width+' '+name,async()=>{
                    const frame=await page.waitForSelector('[data-product-preview="'+name+'"] img')
                    const image=await frame.evaluate(async img=>{
                        img.scrollIntoView({block:'center'})
                        await img.decode()
                        const rect=img.getBoundingClientRect()
                        const canvas=document.createElement('canvas')
                        canvas.width=216
                        canvas.height=140
                        const ctx=canvas.getContext('2d')
                        ctx.drawImage(img,0,0,canvas.width,canvas.height)
                        const {data:pixels}=ctx.getImageData(0,0,canvas.width,canvas.height)
                        const tones=new Set()
                        let ink=0
                        for(let i=0;i<pixels.length;i+=4){
                            const r=pixels[i],g=pixels[i+1],b=pixels[i+2]
                            tones.add((r>>4)*256+(g>>4)*16+(b>>4))
                            if(Math.min(r,g,b)<202) ink++
                        }
                        return {src:new URL(img.currentSrc).pathname,alt:img.alt,width:img.naturalWidth,
                            height:img.naturalHeight,visible:rect.width>180 && rect.left>=0 && rect.right<=innerWidth+1,
                            tones:tones.size,inkRatio:ink/(canvas.width*canvas.height)}
                    })
                    if(image.src!=='/home-illustrations/'+name+'.webp' || !image.alt || image.width!==1080
                        || image.height!==720 || !image.visible || image.tones<18 || image.inkRatio<0.01){
                        throw Error('Home preview failed image checks: '+JSON.stringify(image))
                    }
                })
                if(width===1440){
                    await test('original product capture '+name,async()=>{
                        const link=await page.waitForSelector('[data-product-preview="'+name+'"] figcaption a')
                        const target=await link.evaluate(async a=>{
                            const capture=new Image()
                            capture.src=a.href
                            await capture.decode()
                            return {path:new URL(a.href).pathname,label:a.getAttribute('aria-label'),
                                width:capture.naturalWidth,height:capture.naturalHeight}
                        })
                        if(target.path!=='/home-previews/'+name+'.webp' || !target.label
                            || target.width!==1080 || target.height!==700) throw Error('Product capture link failed')
                    })
                }
            }
        }
        await page.setViewport({width:1440,height:1020,deviceScaleFactor:1})
        await page.goto(origin+'/login',options)
        await page.waitForSelector('input[autocomplete=username]')
        await page.type('input[autocomplete=username]',settings.Username || settings.Email)
        await page.type('input[type=password]',settings.Password)
        await page.click('button[type=submit]')
        await page.waitForFunction(()=>location.pathname!='/login',{timeout:40000})
        checks.push('fresh browser login')
        for(const [path,items] of [
            ['/codesets',['Google UUID v1.6.0']],['/doc-collections',['A Web Crawler With asyncio Coroutines','Pipelines and cancellation']],
            ['/diagram-sets',['A build graph with a shared dependency','A rolling update and its readiness gate']],['/paradigms',['Verify a source location','Draw a source-backed','Write a traceable']],
            ['/skills',['Locate a Go symbol','Architecture','架构']],['/studio',['Source review desk']],['/market',['Little’s law','Rules of Machine Learning','A build graph','A rolling update','Google UUID','UUID text decoding']],
            ['/tasks',['Session success','Live dashboard across analysis jobs','成功率','运行概览','队列']],['/tasks/agent',['Google UUID','ParseBytes','会话','Sessions']],['/tasks/routines',['Go review workspace health digest','UUID review automation digest']],
            ['/tasks/all',['Google UUID','Go review workspace health digest','UUID review automation digest','ParseBytes']],
            ['/tack/workflows',['Locate a Go symbol with source evidence']],
            ['/tasks/services',['PostgreSQL','Neo4j','Redis']],['/tack',['Source','Tools','工具']],['/tack/tools',['search_entities','Search','搜索']],['/tack/skills',['Locate a Go symbol','Architecture','架构']],
            ['/tack/memory',['UUID parse and generate evidence','Gin request lifecycle evidence']],['/tack/hooks',['routine.run_finished']],['/tack/models',['deepseek','DeepSeek']],['/tack/llm',['DeepSeek','deepseek']],
        ]) await test(path,()=>visit(path,items))
        for(const [key,needle] of [['go','Bounded parallelism'],['aosa','coroutine'],['ml','Rule #43']]) {
            await test('reading '+key,async()=>{
                await visit('/doc-collections/'+items['reading_'+key].id,[needle])
                if(key==='aosa') {
                    await page.waitForFunction(()=>Array.from(document.images).filter(i=>i.src.includes('/showcase-readings/crawler/')).length===4,{timeout:18000})
                    for(const img of await page.$$('img[src*="/showcase-readings/crawler/"]')) {
                        await img.evaluate(i=>i.scrollIntoView({block:'center'}))
                        await page.waitForFunction(i=>i.complete&&i.naturalWidth>40,{timeout:12000},img)
                    }
                }
            })
        }
        for(const project of ['gin','uuid']) {
            const item=items[project+'_system_paradigm']
            await test(project+' system paradigm',async()=>{
                await visit('/paradigms/'+item.id,[item.title])
                await page.waitForFunction(()=>[...document.querySelectorAll('article a[href]')].some(a=>a.textContent.trim()==='证据'),{timeout:15000})
            })
        }
        for(const [key,engine] of Object.entries(gallery)){
            await test('render '+engine,async()=>{
                await page.goto(origin+'/diagram-sets/'+items['plate_'+key].id,options)
                await page.waitForFunction(()=>{
                    const root=document.querySelector('#diagram-set-panel-preview')
                    if(!root)return false
                    return [...root.querySelectorAll('img')].some(i=>i.complete&&i.naturalWidth>40)||
                        [...root.querySelectorAll('svg')].some(s=>s.querySelectorAll('g,text,rect,path').length>7)
                },{timeout:55000})
                const panel=await page.$('#diagram-set-panel-preview')
                await panel.screenshot({path:'/evidence/render-'+engine+'.png'})
            })
        }
        for(const [name,path,expected] of [
            ['stored UUID source','/codesets/'+items.uuid.id+'/files?path=uuid.go&line=68',['package uuid','func Parse']],
            ['project space','/codesets/'+items.uuid.id+'/space',['source-review.md']],
            ['Space evidence deep link','/codesets/'+items.uuid.id+'/space?path=test-strategy.md',['These named tests are present in the tagged upstream source']],
            ['generation run','/codesets/'+items.uuid.id+'/runs/'+items.generation.id,['Google UUID','technical_document','deepseek']],
            ['generation output','/codesets/'+items.uuid.id+'/artifacts/'+items.generated_artifact.id,['UUID','Parsing']],
        ]) await test(name,()=>visit(path,expected))
        await page.goto(origin+'/diagram-sets',{waitUntil:'networkidle2',timeout:55000})
        await page.screenshot({path:'/evidence/gallery.png'})
    } finally {
        fs.writeFileSync('/evidence/browser-verified.json',JSON.stringify({passed:failed.length===0&&bad.length===0&&errors.length===0,checks,failed,errors,bad},null,2))
        await browser.close()
    }
    console.log(JSON.stringify({checks:checks.length,failed:failed.map(v=>v.name),errors:errors.length,httpErrors:bad.length}))
    if(failed.length||errors.length||bad.length) process.exitCode=1
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
