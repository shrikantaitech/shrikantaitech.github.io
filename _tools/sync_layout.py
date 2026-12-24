"""Run with Python 3 after changing the shared navigation or adding a public page."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
PAGES = [('/', 'Home'), ('/services.html', 'Services'), ('/products.html', 'Products'),
         ('/blog/', 'Blog'), ('/tools/', 'Free tools'), ('/about.html', 'About'), ('/contact.html', 'Contact')]
MARK = '<a class="sai-logo" href="/" aria-label="ShrikantAI Innovation home"><img src="/assets/logo-mark.png" width="38" height="38" alt="">Shrikant<span>AI</span></a>'

def header(path):
    active = '/' if path == 'index.html' else '/' + path
    if path.startswith(('blog/', 'tools/')):
        active = '/' + path.split('/')[0] + '/'
    menus = {
        'Solutions': [
            ('AI & automation', [('/services.html#s1','AI assistants'),('/services.html#s2','Voice receptionists'),('/services.html#s3','WhatsApp automation'),('/services.html#s4','Sales CRM & workflows')]),
            ('Software', [('/products.html','Product portfolio'),('/dentaldesk/','DentalDesk'),('/services.html#s6','Web applications'),('/services.html#s7','API integration')]),
            ('See it work', [('/voice-agent-demo/','Try the voice demo'),('/#workflow','Run a sample enquiry'),('/#portfolio','Explore workflows'),('/services.html','All services')])],
        'Industries': [
            ('Clinics', [('/dental-clinic-software-pune.html','Dental practices'),('/voice-ai-receptionist-for-clinics.html','Clinic reception'),('/whatsapp-automation-for-clinics-pune.html','Patient reminders')]),
            ('Local services', [('/laundry-ai-automation-pune.html','Laundry & dry cleaning'),('/ngo-automation.html','NGOs & volunteers'),('/sales-automation.html','Sales teams')]),
            ('Plan a pilot', [('/tools/dental-clinic-growth-audit/','Dental clinic audit'),('/tools/business-automation-assessment/','Business assessment'),('/#audit','Free consultation')])],
        'Resources': [
            ('Business tools', [('/tools/','All free tools'),('/tools/missed-call-revenue-calculator/','Missed call calculator'),('/tools/whatsapp-automation-roi/','WhatsApp ROI')]),
            ('Guides', [('/blog/','All articles'),('/blog/ai-receptionist-cost-india/','AI receptionist costs'),('/blog/reduce-dental-no-shows/','Reducing no-shows')]),
            ('Demos', [('/voice-agent-demo/','Meet Aditi'),('/#savings','Time calculator'),('/consultation.html','Request a demo')])]
    }
    def anchor(href, label):
        current = ' aria-current="page"' if active == href else ''
        return f'<a href="{href}"{current}>{label}</a>'
    links = []
    for title, groups in menus.items():
        cols = ''.join('<div><b>'+heading+'</b>'+''.join(anchor(*item) for item in items)+'</div>' for heading, items in groups)
        links.append(f'<details class="sai-menu"><summary>{title}</summary><div class="sai-mega">{cols}</div></details>')
    links.extend(anchor(*item) for item in PAGES[-2:])
    return f'''<header class="sai-bar">
  <div class="sai-row">
    {MARK}
    <button class="sai-toggle" type="button" aria-controls="sai-links" aria-expanded="false" aria-label="Open navigation"><span></span></button>
    <nav id="sai-links" aria-label="Main navigation">{"".join(links)}<a class="sai-audit" href="/consultation.html">Book demo <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16 16 4M5 4h11v11"/></svg></a></nav>
  </div>
</header>'''

def column(title, links):
    items = ''.join(f'<a href="{href}">{label}</a>' for href, label in links)
    return f'<nav aria-label="Footer {title}"><h2>{title}</h2>{items}</nav>'

def footer(path):
    if path == 'dentaldesk/index.html':
        return ''  # Compact access page has its own privacy link and lock information.
    services = [(f'/services.html#s{n}', title) for n, title in enumerate([
        'AI agents','Voice AI','WhatsApp automation','CRM and workflows','Clinic software',
        'Web applications','API integration'], 1)]
    solutions = [('/dentaldesk/', 'DentalDesk'),('/voice-agent-demo/', 'Try voice AI'),
        ('/dental-clinic-software-pune.html','Dental clinics'),
        ('/whatsapp-automation-for-clinics-pune.html','WhatsApp for clinics'),
        ('/voice-ai-receptionist-for-clinics.html','Voice AI for clinics'),
        ('/laundry-ai-automation-pune.html','Laundry and dry cleaning'),('/ngo-automation.html','NGOs'),('/sales-automation.html','Sales teams')]
    return f'''<footer class="sai-foot">
  <div class="sai-row">
    <div>{MARK}<p>AI assistants, automation and custom software for clinics and businesses.</p>
      <a href="tel:+917066100748">+91 70661 00748</a><a href="mailto:hello.shrikantai@gmail.com">hello.shrikantai@gmail.com</a>
      <a href="https://www.linkedin.com/company/shrikantaiinnovationpune/" target="_blank" rel="noopener">LinkedIn</a></div>
    {column("Services", services)}
    {column("Solutions", solutions)}
    {column("Company", PAGES + [('/privacy.html', 'Privacy')])}
    <div class="sai-copy"><span>© <span data-year>2026</span> ShrikantAI Innovation</span><span>Pune, Maharashtra, India</span></div>
  </div>
</footer>'''

def sync():
    for page in sorted(ROOT.rglob('*.html')):
        path = page.relative_to(ROOT).as_posix()
        text = page.read_text()
        if '<body' not in text or path.startswith(('_', 'assets/')):
            continue
        for tag, name, html in [('header', 'sai-bar', header(path)), ('footer', 'sai-foot', footer(path))]:
            if not html:
                continue
            pattern = f'<{tag} class="{name}">.*?</{tag}>'
            if re.search(pattern, text, re.S):
                text = re.sub(pattern, html, text, flags=re.S)
            elif tag == 'header':
                text = re.sub(r'<body[^>]*>', lambda m: m[0]+'\n'+html, text, count=1)
            else:
                text = text.replace('</body>', html+'\n</body>')
        if 'href="/assets/css/site.css"' not in text:
            text = text.replace('</head>', '<link rel="stylesheet" href="/assets/css/site.css">\n<script defer src="/assets/js/site.js"></script>\n</head>')
        skip = '<a class="skip" href="#main">Skip to content</a>'
        if skip in text and text.index(skip)>text.index('<header class="sai-bar">'):
            text = text.replace(skip+'\n','').replace('<header class="sai-bar">',skip+'\n<header class="sai-bar">')
        if text != page.read_text():
            page.write_text(text)

if __name__ == '__main__':
    sync()
