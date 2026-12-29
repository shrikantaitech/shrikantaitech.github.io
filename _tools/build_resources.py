"""Build the public blog, free tools, structured data, RSS and discovery links."""
from datetime import date
from html import escape as esc
import json
from pathlib import Path
import re
from urllib.parse import quote
from xml.etree import ElementTree as ET
from sync_layout import ROOT, sync

BASE = 'https://shrikantaitech.github.io'
BRAND = 'ShrikantAI Innovation'
tools = {
    'calls': dict(slug='missed-call-revenue-calculator', title='Missed call revenue calculator',
        summary='Estimate the value of new enquiries that never get a callback. Exclude repeat callers and calls you already recover.',
        category='Revenue', art='voice',
        fields=[('Unreturned calls per day',4,500), ('Working days per month',26,31),
                ('New enquiries (%)',50,100), ('Expected sale rate (%)',25,100), ('Average first sale (₹)',1200,10000000)],
        method='Multiply daily unreturned calls by working days, the share of new enquiries, their likely sale rate and the first sale value. Count unique callers. Estimate the sale rate from similar answered enquiries. The estimate is potential gross revenue before costs. A callback may recover only a fraction of it.'),
    'roi': dict(slug='whatsapp-automation-roi', title='WhatsApp automation ROI calculator',
        summary='Compare the monthly value of staff time saved with software, messaging and setup costs.',
        category='Time & cost', art='chat',
        fields=[('Routine chats per day',40,10000),('Working days per month',26,31),
                ('Share automated (%)',60,100),('Minutes saved per chat',3,180),
                ('Staff cost per hour (₹)',200,100000),('Monthly fees incl. messages (₹)',3000,10000000),
                ('One-time setup (₹)',12000,10000000)],
        method='Hours saved = daily chats × working days × automated share × minutes saved ÷ 60. Multiply by hourly cost to estimate capacity value. Monthly net value subtracts monthly fees. First-year ROI divides the first year’s net value after setup by all first-year costs. Payback divides setup by positive monthly net value. Time saved only becomes cash savings if actual expenses fall.'),
    'ready': dict(slug='business-automation-assessment', title='Business automation assessment',
        category='Self-assessment', art='compare',
        summary='Choose one recurring task. Find out which steps you can automate and where a person needs to stay involved.',
        checks=[
          ('Does the same request arrive most days?', 'Log one week of requests. Pick the most frequent repeatable question before buying software.'),
          ('Can your team agree on a standard reply?', 'Write one approved response with the exceptions that require a person.'),
          ('Can staff check the latest status in one place?', 'Choose one source of truth and name the person responsible for keeping it current.'),
          ('Do you have permission to use the required data?', 'Check permissions and minimise personal data before testing with customers. Use fictional examples first.'),
          ('Does a named person handle exceptions?', 'Assign a person and a response deadline for requests the workflow cannot handle.')],
        method='Each Yes earns one point. A missing permission or handover takes priority over the score. Use this checklist to plan a small pilot. It does not certify security, compliance or future returns.'),
    'dental': dict(slug='dental-clinic-growth-audit', title='Dental clinic growth audit',
        category='Front desk', art='calendar',
        summary='Check how your reception handles missed calls, confirmations and recalls. Use process details only. No patient information is needed.',
        checks=[
          ('Does every missed enquiry have a callback owner?', 'Assign one receptionist to review missed calls twice a day and record the next action.'),
          ('Do you record each patient’s reminder preferences?', 'Confirm the preferred channel and permission before sending reminders. Record opt-outs immediately.'),
          ('Can patients easily confirm or change a visit?', 'Offer clear confirm, reschedule and cancel options. Ask reception to review changes before updating the calendar.'),
          ('Do you offer cancellations to a waiting list?', 'Keep a list of patients who welcome short-notice calls and assign someone to refill available slots.'),
          ('Does the team review overdue follow-ups weekly?', 'Have a clinician approve the follow-up list and let reception schedule only the agreed outreach.'),
          ('Do you measure missed visits separately from cancellations?', 'Each week divide missed visits by attended plus missed visits. Track advance cancellations separately.')],
        method='One point per Yes. Start with permission gaps, then work through missed enquiries, appointment changes and follow-ups. This operational checklist measures your processes. It cannot predict patient growth or assess clinical care.')
}
for tool in tools.values():
    tool['url']='/tools/'+tool['slug']+'/'

art = {
  'voice':'M-53 0v1m10-12v22m10-37v52m10-43v34m10-53v72M0-49v98m13-80v62m11-46v30m11-39v48m11-32v16m10-8v1',
  'chat':'M-27-36H27Q45-36 45-18V11Q45 29 27 29H-8L-32 46V29Q-45 26-45 11V-18Q-45-36-27-36ZM-20-10H21M-20 5H6',
  'calendar':'M-40-18Q-40-34-24-34H24Q40-34 40-18V26Q40 42 24 42H-24Q-40 42-40 26ZM-40-9H40M-21-44V-24M21-44V-24M-13 15L-3 25L16 6',
  'compare':'M-44-16H39L20-35M39-16L20 3M44 19H-39L-20 38M-39 19L-20 0',
  'laundry':'M-20-40H20Q35-40 35-25V27Q35 42 20 42H-20Q-35 42-35 27V-25Q-35-40-20-40ZM-35-20H35M-20-30H-10M20-30h.1M0-10A21 21 0 1 1-.01-10M-20 11Q-10 1 0 11T20 11'
}

def graphic(name):
    return f'''<svg class="art {name}" viewBox="0 0 400 205" aria-hidden="true" fill="none" stroke="currentColor">
    <g transform="translate(200 102)"><g opacity=".28">
    {''.join(f'<ellipse rx="{98+i*13}" ry="{60+i*6}" transform="rotate({i*7-42})"/>' for i in range(10))}
    </g><circle r="69" fill="#0b1a36" stroke-width="1.5"/><path d="{art[name]}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
    <g fill="currentColor"><circle cx="-89" cy="38" r="4"/><circle cx="114" cy="-49" r="5"/><circle cx="95" cy="71" r="3"/></g></g></svg>'''

def read_article(file):
    meta, body=file.read_text().split('\n',1)
    data=json.loads(meta)
    data.update(body=body.strip(),url='/blog/'+file.stem+'/',minutes=max(1,round(len(re.sub('<.*?>','',body).split())/185)))
    date.fromisoformat(data['date'])
    assert data['tool'] in tools and data['art'] in art
    return data

articles=sorted(map(read_article, sorted((ROOT/'_tools/articles').glob('*.txt'))),
                key=lambda x:(x.get('featured',False),x['date']), reverse=True)
pages=[]

def page(url, title, description, inner, schema, script=False, seo_title=None):
    pages.append(BASE+url)
    section='Blog' if url.startswith('/blog/') else 'Free tools'
    parent='/blog/' if section=='Blog' else '/tools/'
    crumbs=[('/', 'Home'),(parent,section)]
    if parent!=url: crumbs.append((url,title))
    markup={'@context':'https://schema.org','@graph':[
        dict(schema,url=BASE+url,description=description,inLanguage='en-IN'),
        {'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':i,'name':label,'item':BASE+path}
          for i,(path,label) in enumerate(crumbs,1)]}]}
    structured=json.dumps(markup,ensure_ascii=False).replace('</','<\\/')
    name=esc(seo_title or title)+' | ShrikantAI'
    description=esc(description)
    dest=ROOT/url.strip('/')/'index.html'
    dest.parent.mkdir(exist_ok=True, parents=True)
    dest.write_text(f'''<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{name}</title>
<meta name="description" content="{description}">
<link rel="canonical" href="{BASE+url}">
<meta property="og:type" content="{'article' if schema['@type']=='BlogPosting' else 'website'}">
<meta property="og:title" content="{name}">
<meta property="og:description" content="{description}">
<meta property="og:url" content="{BASE+url}">
<meta property="og:image" content="{BASE}/assets/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="alternate" type="application/rss+xml" title="ShrikantAI Blog" href="/blog/feed.xml">
<link rel="icon" href="/favicon.ico">
<link rel="stylesheet" href="/assets/css/style.css">
<link rel="stylesheet" href="/assets/css/pages.css">
<link rel="stylesheet" href="/assets/css/site.css">
<link rel="stylesheet" href="/assets/css/resources.css">
<script type="application/ld+json">{structured}</script>
<script defer src="/assets/js/site.js"></script>
<script defer src="/assets/js/analytics.js"></script>
<script defer src="/assets/js/main.js?v=actions1"></script>
{'<script defer src="/assets/js/tools.js"></script>' if script else ''}
</head>
<body class="sai-page resources">
<a class="skip" href="#main">Skip to content</a>
<main id="main">
{inner}
</main>
</body></html>
''')

def index_schema(label,entries):
    return {'@type':'CollectionPage','name':label,'mainEntity':{'@type':'ItemList','itemListElement':[
      {'@type':'ListItem','position':n,'url':BASE+entry['url'],'name':entry['title']} for n,entry in enumerate(entries,1)]}}

def tile(item,action):
    category=esc(item.get('category') or item['topic'])
    return f'''<a class="resource-card" href="{item['url']}">{graphic(item['art'])}
<div><span class="resource-label">{category}</span><h2>{esc(item['title'])}</h2>
<p>{esc(item.get('summary') or item['description'])}</p><strong>{action} →</strong></div></a>'''

def cta(subject):
    msg=quote('Hello ShrikantAI, I would like a free 30-minute enquiry audit. I am interested in '+subject+'.')
    return f'<a class="action" href="https://wa.me/917066100748?text={msg}" target="_blank" rel="noopener">Free audit on WhatsApp →</a>'

def hero(back,title,description):
    return f'<section class="resource-hero"><div class="wrap">{back}<h1>{title}</h1><p>{esc(description)}</p></div></section>'

def blog():
    desc='Work out what a voice agent could cost, how to handle WhatsApp enquiries and where a person should take over.'
    header=hero('<span class="resource-label">ShrikantAI blog</span>','Automation guides for <span>local businesses</span>',desc)
    page('/blog/','AI automation blog for clinics and small businesses',desc,
        header+'<div class="wrap listing posts">'+''.join(tile(a,'Read guide') for a in articles)+'</div>',
        index_schema('ShrikantAI blog',articles),seo_title='AI automation blog for small businesses')
    rss=ET.Element('rss',version='2.0')
    channel=ET.SubElement(rss,'channel')
    for k,v in [('title',BRAND+' blog'), ('link',BASE+'/blog/'), ('description',desc)]:
        ET.SubElement(channel,k).text=v
    for a in articles:
        tool=tools[a['tool']]
        node=ET.SubElement(channel,'item')
        for k,v in [('title',a['title']),('link',BASE+a['url']),('guid',BASE+a['url']),('description',a['description'])]:
            ET.SubElement(node,k).text=v
        byline=f'''<p class="byline">{BRAND} · <time datetime="{a['date']}">{date.fromisoformat(a['date']):%d %b %Y}</time> · {a['minutes']} min read</p>'''
        header=hero('<a class="back" href="/blog/">← Blog</a> · '+esc(a['topic']),esc(a['title']),a['description'])
        aside=f'''<aside class="resource-side">{graphic(a['art'])}<span class="resource-label">Free tool</span><h2>{tool['title']}</h2>
<p>{tool['summary']}</p><a class="action" href="{tool['url']}">Try the tool →</a></aside>'''
        body=f'''{header}<div class="wrap reading"><article>{byline}
{a['body']}
<h2>Talk through your numbers</h2><p>Bring a week of totals to a free 30-minute call. Keep customer and patient details private.</p>{cta(a['title'].rstrip('?'))}
</article>{aside}</div>'''
        author={'@type':'Organization','name':BRAND,'url':BASE+'/'}
        page(a['url'],a['title'],a['description'],body,{'@type':'BlogPosting','headline':a['title'],'author':author,
            'publisher':author,'datePublished':a['date'],'mainEntityOfPage':BASE+a['url'],'articleSection':a['topic']},seo_title=a.get('seo_title'))
    ET.ElementTree(rss).write(ROOT/'blog/feed.xml',encoding='utf-8',xml_declaration=True)

def form_rows(tool):
    if 'fields' in tool:
        for i,(label,value,maximum) in enumerate(tool['fields']):
            yield f'<label>{label}<input type="number" min="0" max="{maximum}" step="1" name="q{i}" required value="{value}"></label>'
    else:
        for i,(question,tip) in enumerate(tool['checks']):
            yield f'''<fieldset data-tip="{esc(tip)}"><legend>{i+1}. {esc(question)}</legend>
<label><input type="radio" name="q{i}" value="1" required> Yes</label>
<label><input type="radio" name="q{i}" value="0"> No</label></fieldset>'''

def free_tools():
    desc='Estimate the cost of missed calls, compare WhatsApp costs or check your front desk process. Get results in your browser without sharing contact details.'
    header=hero('<span class="resource-label">Free business tools</span>','Where could you <span>save time or money?</span>',desc)
    page('/tools/','Free business automation calculators and audits',desc,
         header+'<div class="wrap listing">'+''.join(tile(t,'Open tool') for t in tools.values())+'</div>',
         index_schema('Free business tools',tools.values()))
    for key,t in tools.items():
        calc='fields' in t
        prompt='Edit the example numbers to see your estimate.' if calc else 'Choose Yes or No for each question.'
        action='Calculate' if calc else 'See my results'
        guides=''.join(f'<a href="{a["url"]}">{esc(a["title"])} →</a>' for a in articles if a['tool']==key)
        header=hero('<a class="back" href="/tools/">← Free tools</a> · '+esc(t['category']),t['title'],t['summary'])
        body=f'''{header}<div class="wrap workbench"><div class="work-card">
<h2>{'Your numbers' if calc else 'Your checklist'}</h2><p>{prompt} Your entries stay on this device.</p>
<noscript>Enable JavaScript to run this tool.</noscript>
<form id="business-tool" data-tool="{key}">
<div class="{'numbers' if calc else 'checks'}">{''.join(form_rows(t))}</div>
<div class="commands"><button class="action" type="submit" disabled>{action} →</button><button class="reset" type="reset">Reset</button></div>
</form></div>
<aside class="resource-side result"><div id="result" tabindex="-1" aria-live="polite" aria-atomic="true">
<span class="resource-label">Your result</span><h2>{'Monthly estimate' if calc else 'Your action plan'}</h2><p>{prompt}</p></div>
{cta(t['title'])}<small>WhatsApp opens with the topic only. You choose whether to send.</small></aside></div>
<div class="wrap notes"><h2>How it works</h2><p>{esc(t['method'])}</p><h2>Related reading</h2>{guides}</div>'''
        page(t['url'],t['title'],t['summary'],body,{'@type':'WebPage','name':t['title'],'isAccessibleForFree':True},True)

if __name__=='__main__':
    blog()
    free_tools()
    sync()
    sitemap=ROOT/'sitemap.xml'
    marker='  <!-- Resources -->'
    original, _, tail=sitemap.read_text().partition(marker)
    original=original.split('</urlset>')[0].rstrip()
    # Keep standalone pages added after the resource block on future rebuilds.
    preserved=[]
    if tail.strip():
        node=ET.fromstring('<urlset>'+tail)
        for item in node.findall('url'):
            loc=item.findtext('loc','')
            if not loc.startswith((BASE+'/blog/',BASE+'/tools/')):
                preserved.append('  '+ET.tostring(item,encoding='unicode').strip()+'\n')
    sitemap.write_text(original+'\n'+marker+'\n'+''.join('  <url><loc>'+url+'</loc></url>\n' for url in pages)+''.join(preserved)+'</urlset>\n')
