#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["beautifulsoup4==4.13.4", "markdownify==1.2.0"]
# ///
"""Import licensed originals as Markdown. Keep source URLs, authors, code and figures."""
import argparse
import os
import re
from pathlib import Path
from urllib.parse import urljoin
from urllib.request import Request, urlopen
from bs4 import BeautifulSoup
from markdownify import MarkdownConverter
from client import Showcase, checksum

SOURCES = [
    ('go','Go Concurrency Patterns: Pipelines and cancellation','Sameer Ajmani',
     'https://go.dev/blog/pipelines','https://go.dev/doc/copyright','CC BY 4.0; Go code under the Go BSD license',
     '.Article .markdown',['Go','concurrency','cancellation'],1800),
    ('aosa','A Web Crawler With asyncio Coroutines','A. Jesse Jiryu Davis and Guido van Rossum',
     'https://aosabook.org/en/500L/a-web-crawler-with-asyncio-coroutines.html','https://aosabook.org/en/index.html',
     'CC BY 3.0 Unported','body',['Python','asyncio','architecture'],5800),
    ('ml','Rules of Machine Learning: Best Practices for ML Engineering','Martin Zinkevich',
     'https://developers.google.com/machine-learning/guides/rules-of-ml','https://developers.google.com/terms/site-policies',
     'CC BY 4.0; code samples under Apache 2.0','.devsite-article-body',['ML engineering','evaluation','production'],6000),
]


def download(url):
    req=Request(url,headers={'User-Agent':'CodeScalpel-ReadingLibrary/1.0','Accept-Language':'en'})
    with urlopen(req,timeout=45) as res:
        return res.read()


class ArticleMarkdown(MarkdownConverter):
    def convert_pre(self, el, text, parent_tags):
        code = el.get_text().strip('\n')
        language = self.options['code_language']
        return '\n\n~~~'+language+'\n'+code+'\n~~~\n\n'


def readings(app, archive):
    archive.mkdir(parents=True,exist_ok=True)
    slug='open-engineering-reading-room'
    app.ensure('reading_collection','/document-collections','collections',{'slug':slug},'/document-collections',
               {'name':'Engineering reading room','slug':slug,'description':'Complete readings from the original publishers, with author credits, source links, and locally preserved figures.'})
    for key,title,author,url,rights,license_name,selector,tags,minimum in SOURCES:
        cache=archive/(key+'.html')
        if not cache.exists():
            cache.write_bytes(download(url))
        payload=cache.read_bytes()
        root=BeautifulSoup(payload,'html.parser').select_one(selector)
        if root is None:
            raise RuntimeError('Missing article body in '+url)
        for node in root.select('script, style, nav, footer, .titlebox, .banner, .devsite-key-takeaways-panel, devsite-toc, .devsite-heading-link, devsite-playlist, button, iframe'):
            node.decompose()
        for a in root.select('a[href]'):
            a['href']=urljoin(url,a['href'])
        figures=[]
        for img in root.select('img[src]'):
            original=urljoin(url,img['src'])
            if key=='aosa' and '/crawler-images/' in original:
                name=original.rsplit('/',1)[-1]
                if not re.fullmatch(r'[a-z0-9-]+\.png',name):
                    raise ValueError('Unexpected figure name '+name)
                asset=Path(__file__).resolve().parents[2]/'frontend/public/showcase-readings/crawler'/name
                if not asset.is_file():
                    raise ValueError('Missing bundled, credited figure '+name)
                figures.append({'original':original,'path':'/showcase-readings/crawler/'+name,'sha256':checksum(asset.read_bytes())})
                img['src']=figures[-1]['path']
            else:
                img['src']=original
        body=ArticleMarkdown(heading_style='ATX',bullets='-',code_language={'go':'go','aosa':'python','ml':''}[key]).convert_soup(root).strip()
        words=len(re.findall(r'\b[\w-]+\b',body))
        if words<minimum or (key=='aosa' and len(figures)!=4) or (key in ('aosa','go') and '~~~' not in body):
            raise RuntimeError(f'Incomplete article conversion for {key}: {words} words, {len(figures)} figures')
        markdown=f'# {title}\n\n**{author}**\n\n[Original article]({url}) · [Publisher licensing terms]({rights}) · {license_name}.\n\nConverted from the publisher’s HTML to Markdown for this reading room. The original wording, code examples, and figure credits are retained.\n\n'+body
        endpoint='/document-collections/'+app.id('reading_collection')+'/documents'
        doc_key='reading_'+key
        app.ensure(doc_key,endpoint,'documents',{'title':title},endpoint,{'title':title,'markdown':markdown,'tags':tags})
        app.once(doc_key+'_publish',lambda:app.api('/documents/'+app.id(doc_key)+'/publish',{}))
        reread=app.api('/documents/'+app.id(doc_key))
        if reread['markdown']!=markdown:
            raise ValueError('Stored Markdown and the imported edition differ: '+title)
        app.record(doc_key+'_source',{'title':title,'author':author,'url':url,'rights':rights,'license':license_name,'source_sha256':checksum(payload),'markdown_sha256':checksum(markdown.encode()),'words_including_examples':words,'figures':figures})


if __name__=='__main__':
    base=Path(os.environ.get('CS_BUILD_ROOT',str(Path.home()/'BUILD')))/'projs/code-scalpel'
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--access',type=Path,default=base/'secrets/access.txt')
    parser.add_argument('--state-dir',type=Path,default=base/'verification/showcase')
    args=parser.parse_args()
    app=Showcase(args.access,args.state_dir)
    readings(app,args.state_dir/'articles')
