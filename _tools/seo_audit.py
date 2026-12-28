"""Offline sitemap/metadata/internal link regression gate for public pages."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
from xml.etree import ElementTree as ET
import argparse
import json

ROOT=Path(__file__).resolve().parents[1]
BASE='https://shrikantaitech.github.io'
NS={'s':'http://www.sitemaps.org/schemas/sitemap/0.9'}

class Page(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.tags=[]; self.title=''; self.in_title=False
        self.jsonld=[]; self.in_json=False; self.json_text=''
        self.feed(text)
    def handle_starttag(self, tag, attrs):
        a=dict(attrs); self.tags.append((tag,a))
        if tag=='title': self.in_title=True
        if tag=='script' and a.get('type')=='application/ld+json':
            self.in_json=True; self.json_text=''
    def handle_endtag(self, tag):
        if tag=='title': self.in_title=False
        if tag=='script' and self.in_json:
            self.jsonld.append(json.loads(self.json_text)); self.in_json=False
    def handle_data(self, data):
        if self.in_title: self.title+=data
        if self.in_json: self.json_text+=data
    def attrs(self, tag, **match):
        return [a for t,a in self.tags if t==tag and all(a.get(k)==v for k,v in match.items())]

def path_for(url):
    path=unquote(urlsplit(url).path).lstrip('/')
    return path+'index.html' if urlsplit(url).path.endswith('/') else path

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--inventory',type=Path,help='Optional repository inventory when testing a partial checkout')
    args=parser.parse_args()
    paths=set(args.inventory.read_text().splitlines()) if args.inventory else {p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*') if p.is_file()}
    urls=[x.text for x in ET.parse(ROOT/'sitemap.xml').findall('s:url/s:loc',NS)]
    assert len(urls)==len(set(urls)) and urls
    assert 'Sitemap: '+BASE+'/sitemap.xml' in (ROOT/'robots.txt').read_text()
    pages={}; titles=set(); descriptions=set()
    for url in urls:
        assert url.startswith(BASE+'/') and not urlsplit(url).query and not urlsplit(url).fragment,url
        path=path_for(url); page=Page((ROOT/path).read_text());pages[path]=page
        assert page.title.strip() and page.title not in titles,(path,'title')
        titles.add(page.title)
        desc=page.attrs('meta',name='description')
        assert len(desc)==1 and desc[0]['content'] and desc[0]['content'] not in descriptions,(path,'description')
        descriptions.add(desc[0]['content'])
        assert [a.get('href') for a in page.attrs('link',rel='canonical')]==[url],(path,'canonical')
        assert page.attrs('meta',name='viewport') and len(page.attrs('h1'))==1,(path,'viewport or heading')
        assert not any('noindex' in a.get('content','').lower() for a in page.attrs('meta',name='robots')),path
        assert page.jsonld,(path,'structured data')
    links=0
    for url in urls:
        path=path_for(url);page=pages[path]
        for tag,a in page.tags:
            href=a.get('href') if tag in ('a','link') else a.get('src') if tag in ('script','img') else None
            if not href:continue
            u=urlsplit(urljoin(url,href))
            if u.netloc!=urlsplit(BASE).netloc or u.scheme not in ('http','https'):continue
            target=path_for(u.geturl())
            assert target in paths,(path,href,'missing target')
            if u.fragment and target in pages:
                assert any(x.get('id')==unquote(u.fragment) for _,x in pages[target].tags),(path,href,'missing fragment')
            links+=1
    for path in sorted(paths):
        if not path.endswith('.html') or path.startswith('.git/'):
            continue
        page=pages.get(path) or Page((ROOT/path).read_text())
        url=BASE+'/'+(path[:-len('index.html')] if path.endswith('/index.html') else '' if path=='index.html' else path)
        for a in page.attrs('a'):
            href=a.get('href')
            if not href or href.startswith('#'):
                continue
            u=urlsplit(urljoin(url,href))
            if u.netloc!=urlsplit(BASE).netloc or u.scheme not in ('http','https'):
                continue
            target=path_for(u.geturl())
            assert target in paths or target.rstrip('/')+'/index.html' in paths,(path,href,'missing link target')
    print(f'PASS: {len(urls)} unique sitemap URLs, titles, descriptions, canonicals, H1s, viewports and JSON-LD; {links} internal references.')

if __name__=='__main__':main()
