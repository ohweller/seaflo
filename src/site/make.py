# builds site/ (upload-ready, works offline once opened) and files/ (double-click copies)
import base64,glob,hashlib,json,os,re,math,zipfile,cairosvg
P='/home/claude/play/dist/index.html';T='/home/claude/trainer/';C=T+'dist/index.html'
rd=lambda p:open(p,encoding='utf-8').read()
def fonts():
    o=''
    for n,w in (('Fredoka',600),('Nunito',500),('Nunito',700),('Nunito',800)):
        g=glob.glob(f'/tmp/fs_*{n.lower()}*/package/files/{n.lower()}-latin-{w}-normal.woff2')
        if g:o+="@font-face{font-family:%s;font-weight:%d;src:url(data:font/woff2;base64,%s) format('woff2')}\n"%(n,w,base64.b64encode(open(g[0],'rb').read()).decode())
    return o
def selfcontained(s,folder):
    s=re.sub(r'<link rel="stylesheet" href="https://fonts[^>]*>\n?',lambda m:'<style>\n'+fonts()+'</style>\n',s)
    return re.sub(r'<script src="([\w.-]+)"></script>',lambda m:'<script>\n'+rd(folder+m[1])+'</script>',s)
play=selfcontained(rd(P),'/home/claude/play/')
if os.path.exists(C):coach=selfcontained(rd(C),T+'dist/');src='dist'
else:coach=selfcontained(rd(T+'index.html'),T);src='stand-in from current trainer files'
VP=re.compile(r'<meta name="viewport"[^>]*>')
def pwa(s,color,name):
    head=f'''<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" type="image/png" href="icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="{name}">
<meta name="theme-color" content="{color}">
<style>html{{background:{color}}}body{{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)!important}}#home,#game{{min-height:calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom))!important}}</style>
<script>if(/^https?:$/.test(location.protocol)&&'serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{{}}))</script>
'''
    s=VP.sub('<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',s,1)
    if '<!--HEAD-->' in s:return s.replace('<!--HEAD-->',head,1)
    m=VP.search(s);return s[:m.end()]+'\n'+head+s[m.end():]
for d in('site','files'):os.makedirs(d,exist_ok=True)
def wr(p,b):open(p,'wb').write(b if isinstance(b,bytes) else b.encode())
wr('files/Low and Behold.html',play.replace('<!--HEAD-->',''));wr('files/Low and Behold coach.html',coach)
N='/home/claude/play/dist/net.html'
out={'index.html':pwa(rd(N),'#17795a','Low &amp; Behold'),'coach.html':pwa(coach,'#2d1b57','L&amp;B coach')}
cards=[(-24,'#18337f','#fff','\u22122'),(0,'#f1ead6','#1b1d22','5'),(24,'#d2572f','#1b1d22','11')]
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#17795a"/><g transform="translate(256 262) scale(.84) translate(-256 -240)">'
for a,c,t,n in cards:svg+=f'<g transform="rotate({a} 256 560)"><rect x="182" y="122" width="148" height="208" rx="26" fill="#063526" opacity=".35"/><rect x="182" y="114" width="148" height="208" rx="26" fill="{c}"/><text x="256" y="250" text-anchor="middle" font-family="Liberation Sans,Arial" font-weight="700" font-size="92" fill="{t}">{n}</text></g>'
svg+='</g></svg>'
for z in(180,192,512):out[f'icon-{z}.png']=cairosvg.svg2png(svg.encode(),output_width=z,output_height=z)
out['manifest.webmanifest']=json.dumps({'name':'Low and Behold','short_name':'Low & Behold','start_url':'./','scope':'./','display':'standalone','background_color':'#17795a','theme_color':'#17795a','icons':[{'src':f'icon-{z}.png','sizes':f'{z}x{z}','type':'image/png','purpose':'any'} for z in(192,512)]+[{'src':'icon-512.png','sizes':'512x512','type':'image/png','purpose':'maskable'}],'shortcuts':[{'name':'Coach','url':'coach.html'}]},indent=1)
# iPhones start a home-screen icon from the manifest, so the coach needs its own
m=json.loads(out['manifest.webmanifest']);m.update(name='Low and Behold coach',short_name='L&B coach',start_url='coach.html',background_color='#2d1b57',theme_color='#2d1b57',id='coach.html');del m['shortcuts'];out['coach.webmanifest']=json.dumps(m,indent=1)
out['coach.html']=out['coach.html'].replace('href="manifest.webmanifest"','href="coach.webmanifest"')
h=hashlib.sha256()
for k in sorted(out):b=out[k];h.update(k.encode()+(b if isinstance(b,bytes) else b.encode()))
ver=h.hexdigest()[:12]
out['sw.js']='''// keeps the whole app on the device; the name changes whenever any file does
const CACHE = 'lowbehold-%s', FILES = %s;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^(skyjo|lowbehold)-/.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok && !r.redirected && r.type === 'basic') return c.put(e.request, r.clone()).then(() => r); return r; });
    if (hit && e.request.mode === 'navigate') return Promise.race([net, new Promise((_, no) => setTimeout(no, 2500))]).catch(() => hit); // newest page when online, saved page when not
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net.catch(() => e.request.mode === 'navigate' ? c.match('./') : Response.error());
  }));
});
'''%(ver,json.dumps(['./']+sorted(out)))
for k,b in out.items():wr('site/'+k,b)
with zipfile.ZipFile('Low-and-Behold-offline-site.zip','w',zipfile.ZIP_DEFLATED) as z:
    for k in sorted(out):z.write('site/'+k,k)
print('built',ver,'| coach:',src,'|',{k:len(b)//1024 for k,b in out.items()})
