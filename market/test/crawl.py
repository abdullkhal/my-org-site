"""Inspect rendered anonymous V6 links on localhost, without contacting external hosts."""
from html.parser import HTMLParser
from urllib.request import urlopen
from urllib.parse import urljoin,urlsplit,urldefrag
from xml.etree import ElementTree
import sys,re

base = 'http://127.0.0.1:' + str(int(sys.argv[1] if len(sys.argv)>1 else 3000))
todo = set(['/','/index.html','/search.html','/sitemap.xml','/robots.txt','/feed.xml'])
seen,fragments,problems = {},set(),set()
class Page(HTMLParser):
    def __init__(self, route):
        super().__init__()
        self.route=route
        self.ids=set()
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        if 'id' in d:self.ids.add(d['id'])
        if tag not in ('a','script','img','link'):return
        ref=d.get('href') or d.get('src')
        if not ref:return
        full=urljoin(base+self.route,ref)
        if not full.startswith(base+'/'):return
        url,anchor=urldefrag(full[len(base):])
        if anchor:fragments.add((url,anchor))
        todo.add(url)
while todo:
    url=todo.pop()
    if url in seen:continue
    assert len(seen)<500
    seen[url]=set()
    try:
        with urlopen(base+url,timeout=10) as res:
            if url=='/sitemap.xml':
                todo.update(urlsplit(loc.text).path for loc in ElementTree.fromstring(res.read()).findall('.//{*}loc'))
            if res.headers.get_content_type()!='text/html':continue
            doc=res.read().decode()
            scan=Page(url)
            scan.feed(doc)
            seen[url]=scan.ids
            for match in re.findall(r'pre-launch initiative|preview only|prototype|AI-generated|Image credits|environment could not retrieve|founder.supplied|internal research',doc,re.I):
                problems.add((url,match))
    except Exception as ex:problems.add((url,str(ex)))
for url,anchor in fragments:
    if anchor not in seen[url]:problems.add((url,'#'+anchor))
print(len(seen),'internal URLs and',len(fragments),'fragments.',len(problems),'problems')
for p in sorted(problems):print(*p)
sys.exit(int(bool(problems)))
