"""Reproduce the authorized ngrok edition from publisher HTML and real browser captures."""
import json
import re
from pathlib import Path
from urllib.parse import urljoin

from bs4 import BeautifulSoup
from markdownify import MarkdownConverter

from client import checksum
from import_readings import download
from studio_materials import asset

SOURCE = 'https://ngrok.com/blog/prompt-caching'
PUBLIC = '/showcase-readings/ngrok-prompt-caching/'
MEDIA = Path(__file__).resolve().parents[2]/'frontend/public'/PUBLIC.strip('/')


def normalized(text):
    return ' '.join(text.split())


class PublisherMarkdown(MarkdownConverter):
    def escape(self, text, parent_tags):
        return super().escape(text, parent_tags).replace('$', r'\$')


def matrix_equation(group):
    copy = BeautifulSoup(str(group),'html.parser')
    expressions, captions, matrices = [], [], []
    for index, figure in enumerate(copy.select('figure')):
        label = figure.select_one('[aria-hidden=true]').get_text(strip=True)
        caption = normalized(figure.figcaption.get_text())
        rows = [[td.get_text(strip=True) for td in tr.select('td')] for tr in figure.select('tr')]
        if not rows or not all(len(row)==len(rows[0]) for row in rows):
            raise ValueError('Incomplete matrix '+label)
        if not all(re.fullmatch(r'-?(?:\d+(?:\.\d+)?|∞)', n) for row in rows for n in row):
            raise ValueError('Unexpected numeric cell in '+label)
        if not re.fullmatch(r'[a-zA-Z0-9 ()]+',label):
            raise ValueError('Unexpected matrix label '+label)
        values = r' \\ '.join(' & '.join(n.replace('∞',r'\infty') for n in row) for row in rows)
        expressions.append(r'\underbrace{\begin{bmatrix}'+values+r'\end{bmatrix}}_{\text{'+label+'}}')
        captions.append(caption)
        matrices.append({'label':label, 'caption':caption, 'rows':rows})
        figure.replace_with(' MATRIX'+str(index)+' ')
    operators = {'×':r'\times', '=':'=', 'append':r'\mathbin{\operatorname{append}}',
                 'softmax(':r'\operatorname{softmax}\bigl(', 'mask(':r'\operatorname{mask}\bigl(',
                 ')':r'\bigr)', 'Cache':r'\text{Cache:}\quad'}
    pieces=[]
    for token in copy.stripped_strings:
        token=token.strip()
        if token.startswith('MATRIX'):
            if pieces and pieces[-1].startswith(r'\underbrace'):
                pieces.append(r'\qquad')
            pieces.append(expressions[int(token[6:])])
        else:
            pieces.append(operators[token])
    return ' '.join(pieces), captions, matrices


def edition(html, media=MEDIA):
    source = BeautifulSoup(html,'html.parser')
    article = source.article
    body = article.select_one(':scope > div.grid > div.text-body')
    faq = article.select_one('[data-slot=accordion-item]').parent
    header = article.header
    title = header.h1.get_text(strip=True)
    author = header.select_one('a[href*="/author"]').get_text(strip=True)
    dates = [t['datetime'] for t in header.select('time')]
    manifest = json.loads((media/'figures.json').read_text())
    if manifest['source']!=SOURCE or manifest['html_sha256']!=checksum(html):
        raise ValueError('The captured visuals and article HTML belong to different editions. Recapture them together.')
    groups = {g['index']:g for g in manifest['groups']}
    inline = {g['index']:g for g in manifest['inline']}
    blocks = body.find_all(recursive=False)
    if len(blocks)!=143 or len(groups)!=29 or len(inline)!=2 or len(dates)!=2:
        raise ValueError('Publisher structure changed. Review the source inventory and captures.')
    files = [f for g in groups.values() for f in g['frames']] + list(inline.values())
    for f in files:
        if not re.fullmatch('[a-z0-9-]+[.]webp',f['file']) or checksum((media/f['file']).read_bytes())!=f['sha256']:
            raise ValueError('Missing or changed captured illustration')
    converter = PublisherMarkdown(heading_style='ATX', bullets='-', keep_inline_images_in=['p','a','span','div'])
    chunks, equations, code, prose, captions, inline_code = [], [], [], [], [], []
    def prose_block(tag):
        for a in tag.select('a[href]'):
            if a.get('aria-label')=='Jump to section':
                a.decompose()
            else:
                a['href']=urljoin(SOURCE,a['href'])
        for elem in tag.select('script, style'): elem.decompose()
        items = [tag, *tag.select('p, h2, h3, li')]
        for item in items:
            if item.name in ('p','h2','h3','li') and not item.select_one('p, li'):
                text = normalized(item.get_text())
                if text: prose.append(text)
        inline_code.extend(x.get_text() for x in tag.select('code'))
        return converter.convert_soup(tag).strip()
    for index, block in enumerate(blocks):
        if index in groups:
            g = groups[index]
            main,*extra=g['frames']
            src=PUBLIC+main['file']
            chunks.append('[!['+g['title']+']('+src+')]('+src+')')
            if extra:
                chunks.append('Figure views · '+' · '.join('['+f['label']+']('+PUBLIC+f['file']+')' for f in [main,*extra]))
            if block.select('figure'):
                latex, legends, matrices = matrix_equation(block)
                chunks.append(' '.join(legends))
                captions.extend(legends)
                equations.append({'title':g['title'], 'latex':latex, 'matrices':matrices})
            continue
        if block.get('data-slot')=='code-block':
            pre=block.select_one('[data-slot=code-block-code]')
            raw=pre.code.get_text()
            if not raw or not pre.select('.mantle-code-line'):
                raise ValueError('Empty publisher code example')
            code.append({'language':pre['data-lang'],'sha256':checksum(raw.encode())})
            chunks.append('~~~'+pre['data-lang']+'\n'+raw+'\n~~~')
            continue
        if block.name=='style':
            continue
        if index in inline:
            f=inline[index]
            image=source.new_tag('img',src=PUBLIC+f['file'],alt=f['label'])
            block.svg.replace_with(image)
        for anchor in block.select('a[aria-label="Jump to section"]'):
            anchor.decompose()
        if block.name=='h2':
            for icon in block.select('svg.size-5'):
                icon.decompose()
        if block.name=='svg' or block.select_one('svg,figure,pre,canvas'):
            raise ValueError('Unmapped illustration or example at block '+str(index))
        chunks.append(prose_block(block))
    faq_items=faq.select('[data-slot=accordion-item]')
    chunks.append('## '+article.find('h2',string=re.compile('Frequently asked')).get_text(strip=True))
    for item in faq_items:
        chunks.append(prose_block(item.select_one('h3')))
        chunks.append(prose_block(item.select_one('[data-slot=accordion-body]')))
    if (len(code), sum(len(e['matrices']) for e in equations), len(equations), len(faq_items)) != (7,47,17,5):
        raise ValueError('Publisher code, matrices or FAQ inventory changed')
    if len(prose)<120 or len(inline_code)<100:
        raise ValueError('Incomplete prose or inline examples')
    intro = ('# '+title+'\n\n**'+author+' · ngrok** · Published '+dates[0]+' · Updated '+dates[1]+
             '\n\n[Original interactive article]('+SOURCE+'). Reproduced with permission for this reading room. '
             'Figures are stored locally. Alternate views accompany the interactive figures, and editable matrix notation follows the FAQ.')
    appendix='## Editable matrix notation\n\n'+ '\n\n'.join('### '+eq['title']+'\n\n$$\n'+eq['latex']+'\n$$' for eq in equations)
    markdown='\n\n'.join(part for part in [intro,*chunks,appendix] if part)+'\n'
    facts={'source':SOURCE,'title':title,'author':author,'dates':dates,'html_sha256':checksum(html),
           'markdown_sha256':checksum(markdown.encode()),'groups':len(groups),'files':files,'code':code,
           'equations':equations,'captions':captions,'faq':len(faq_items),'prose':prose,'inline_code':inline_code}
    return markdown,facts


def import_article(app, archive):
    archive.mkdir(parents=True,exist_ok=True)
    cached=archive/'ngrok-prompt-caching.html'
    if not cached.exists():
        cached.write_bytes(download(SOURCE))
    markdown,facts=edition(cached.read_bytes())
    # The same backing document is opened via the personal Studio node and the library.
    node=asset(app,'desk_prompt_caching',None,facts['title'],markdown)
    path='/documents/'+node['ref_id']
    if 'desk_prompt_caching_publish' not in app.items:
        app.api(path,{'tags':['LLM','prompt caching','attention','ngrok']},method='PATCH')
        app.once('desk_prompt_caching_publish',lambda:app.api(path+'/publish',{}))
    (archive/'ngrok-prompt-caching.audit.json').write_text(json.dumps(facts,indent=2,ensure_ascii=False)+'\n')
    from_db=app.api(path)
    if not from_db.get('markdown'):
        raise ValueError('Missing saved article')
    print(facts['title'], 'Studio',node['id'],'document',node['ref_id'],'source edition',facts['markdown_sha256'])
