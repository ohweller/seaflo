# makes one self-contained page: dist/index.html (scripts and fonts inside)
import base64,glob,os
f=lambda n,w:"@font-face{font-family:%s;font-weight:%s;src:url(data:font/woff2;base64,%s) format('woff2')}"%(n,w,base64.b64encode(open(glob.glob('/tmp/fs_*%s*/package/files/%s-latin-%s-normal.woff2'%(n.lower(),n.lower(),w))[0],'rb').read()).decode())
s=open('index.html').read().replace('/*FONTS*/','\n'.join([f('Fredoka',600),f('Nunito',500),f('Nunito',700),f('Nunito',800)]))
for j in ('engine.js','colors.js','tips.js','app.js'):
    t='<script src="%s"></script>'%j; assert t in s; s=s.replace(t,'<script>\n'+open(j).read()+'</script>')
os.makedirs('dist',exist_ok=True);open('dist/index.html','w').write(s);print(len(s)//1024,'KB')
