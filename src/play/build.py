# makes one self-contained page: dist/index.html (scripts and fonts inside)
import base64,glob,os
f=lambda n,w:"@font-face{font-family:%s;font-weight:%s;src:url(data:font/woff2;base64,%s) format('woff2')}"%(n,w,base64.b64encode(open(glob.glob('/tmp/fs_*%s*/package/files/%s-latin-%s-normal.woff2'%(n.lower(),n.lower(),w))[0],'rb').read()).decode())
s=open('src.html').read().replace('/*FONTS*/','\n'.join([f('Fredoka',600),f('Nunito',500),f('Nunito',700),f('Nunito',800)]))
more={'engine.js':'\n'+open('deep.js').read()+'setTimeout(() => { try { Brain.load("'+open('deep.txt').read().strip()+'"); } catch { } }, 150); // the Master bot, once the page is up\n'+open('late.js').read()+'setTimeout(() => Late.load("'+base64.b64encode(open('late.wasm','rb').read()).decode()+'").catch(() => { }), 250); // the Grandmaster bot','play.js':'</script>\n<script>\n'+open('pass.js').read()+'</script>\n<script>\n'+open('hist.js').read()+'</script>\n<script>\n'+open('daily.js').read()+'</script>\n<script>\n'+open('react.js').read()}
for j in ('engine.js','colors.js','play.js'): s=s.replace('<script src="%s"></script>'%j,'<script>\n'+open(j).read()+more.get(j,'')+'</script>')
os.makedirs('dist',exist_ok=True)
open('dist/index.html','w').write(s.replace('<!--NET-->',''))
net=s.replace('<!--NET-->','<script>'+open('/tmp/net/node_modules/peerjs/dist/peerjs.min.js').read()+'</script>\n<script>\n'+open('net.js').read().replace('0/*BUILD*/',str(int(max(os.path.getmtime(p) for p in glob.glob('*.js')+['src.html','deep.txt','late.wasm'])//60)))+'</script>')
open('dist/net.html','w').write(net);print(len(s)//1024,len(net)//1024,'KB')
