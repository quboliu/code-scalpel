/* Capture the publisher's rendered illustrations, including the canvas-only charts. */
const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')
const modules = [process.env.SHOWCASE_NODE_MODULES || path.resolve(__dirname, '../../frontend')]
const { chromium } = require(require.resolve('playwright', { paths: modules }))
const sharp = require(require.resolve('sharp', { paths: modules }))
const url = 'https://ngrok.com/blog/prompt-caching'
const rootSelector = 'article > div.grid > div.text-body'
const diagrams = [
  [2,'latency','Prompt length and time to first token'], [11,'architecture','LLM architecture'],
  [17,'tokenizer','Tokenizer in the architecture'], [20,'tokens','Tokenization of “Check out ngrok.ai”'],
  [26,'generation','Token-by-token generation'], [32,'embedding','Embedding in the architecture'],
  [46,'word-space','Token IDs and embeddings'], [50,'dimensions','Dimensionality of embeddings'],
  [58,'transformer','Transformer in the architecture'], [66,'multiply','Matrix multiplication'],
  [72,'queries','Computing queries'], [75,'keys','Computing keys'], [78,'scores','Attention scores'],
  [82,'mask','Causal mask'], [84,'softmax','Softmax weights'], [89,'attention','Attention weights'],
  [94,'values','Computing values'], [97,'output','Attention output'],
  [104,'rollout','Attention as the prompt grows'], [110,'new-query','Query for the next token'],
  [112,'new-key','Key for the next token'], [114,'append-key','Appending the cached keys'],
  [117,'new-scores','Scores for the next token'], [119,'new-weights','Weights for the next token'],
  [121,'new-value','Value for the next token'], [123,'append-value','Appending the cached values'],
  [125,'new-output','Embedding for the next token'], [128,'cache','Key and value cache'],
  [132,'cache-demo','Cache hits and misses across requests'],
]
async function capture(out, htmlArchive) {
  await fs.mkdir(out, {recursive:true})
  const browser = await chromium.launch()
  const manifest = { source: url, groups: [] }
  try {
    const page = await browser.newPage({viewport:{width:1360,height:1000}, deviceScaleFactor:1.5, colorScheme:'light', locale:'en-US'})
    const response = await page.goto(url, {waitUntil:'domcontentloaded', timeout:90000})
    if (!response.ok()) throw Error('Cannot load publisher page')
    const html = await response.body()
    manifest.html_sha256 = crypto.createHash('sha256').update(html).digest('hex')
    if (htmlArchive) await fs.writeFile(htmlArchive,html,{mode:0o600})
    const blocks = page.locator(rootSelector + ' > *')
    await blocks.nth(46).scrollIntoViewIfNeeded()
    await page.locator(rootSelector + ' canvas').first().waitFor({state:'attached',timeout:60000})
    await page.evaluate(() => document.fonts.ready)
    if (await blocks.count() !== 143) throw Error('Article structure changed. Inventory the current publisher edition.')
    manifest.inline = []
    for (const [index, slug, label] of [[24,'send-icon','Send'], [138,'ngrok-ai','ngrok ai']]) {
      const svg = blocks.nth(index).locator('svg').first()
      const bytes = await sharp(await svg.screenshot()).webp({lossless:true}).toBuffer()
      const file = slug+'.webp'
      await fs.writeFile(path.join(out,file), bytes)
      manifest.inline.push({index, file, label, sha256:crypto.createHash('sha256').update(bytes).digest('hex')})
    }
    for (const [index, slug, title] of diagrams) {
      const el = blocks.nth(index)
      await el.scrollIntoViewIfNeeded()
      const entry = {index, slug, title, frames:[]}
      const matrices = await el.locator('figure').count()
      if (matrices) await el.evaluate(n=>{n.style.paddingBlock='24px'})
      async function snap(key, label) {
        const name = slug + (key ? '-'+key : '') + '.webp'
        await page.waitForTimeout(130)
        const pixels = await el.screenshot({timeout:20000,style:'html { scroll-behavior:auto!important }'})
        const bytes = await sharp(pixels).webp({lossless:true}).toBuffer()
        const stats = await sharp(bytes).stats()
        if (stats.channels[0].stdev < 4) throw Error('Blank illustration '+name)
        await fs.writeFile(path.join(out, name), bytes)
        entry.frames.push({file:name, label, sha256:crypto.createHash('sha256').update(bytes).digest('hex')})
      }
      if (slug==='word-space' || slug==='dimensions') {
        await el.locator('canvas').waitFor({state:'visible'})
        const radios=el.locator('input[type=radio]')
        await radios.first().waitFor({state:'attached'})
        if (await radios.count() !== (slug==='dimensions'?3:2)) throw Error('Missing chart modes '+slug)
        for(let j=0;j<await radios.count();j++){
          const radio=radios.nth(j), value=await radio.getAttribute('value')
          await radio.evaluate(n=>n.click())
          await page.waitForTimeout(1500)
          await snap(j===0?'':value,slug==='dimensions'? value+'D' : value==='tokens'?'Token IDs':'Embeddings')
        }
      } else if (slug==='attention') {
        const cells=el.getByRole('button')
        for(let j=0;j<await cells.count();j++){
          const cell=cells.nth(j)
          await cell.hover()
          await page.waitForTimeout(200)
          await snap(j===0?'':'cell-'+(j+1), await cell.getAttribute('aria-label'))
        }
      } else if (slug==='generation' || slug==='rollout') {
        await snap('', 'Initial state')
        await el.getByRole('button').click()
        await page.waitForTimeout(slug==='generation' ? 1800 : 1100)
        await snap('in-progress','In progress')
        await page.waitForTimeout(slug==='generation' ? 4600 : 2800)
        await snap('later','Later state')
      } else if(slug==='cache-demo'){
        await el.getByText('Miss',{exact:true}).first().waitFor({timeout:30000})
        await snap('','Cache miss')
        await el.getByText('Hit',{exact:true}).first().waitFor({timeout:60000})
        await page.waitForTimeout(500)
        await snap('hit','Cache hit')
      } else {
        await snap('',title)
      }
      if (!entry.frames.length) throw Error('Missing figure '+slug)
      manifest.groups.push(entry)
      console.log(slug, entry.frames.length)
    }
    await fs.writeFile(path.join(out,'figures.json'), JSON.stringify(manifest,null,2)+'\n')
  } finally { await browser.close() }
}
if (!process.argv[2]) throw Error('Supply the output directory for the authorized local edition.')
capture(process.argv[2], process.argv[3]).catch(e=>{console.error(e.message);process.exitCode=1})
