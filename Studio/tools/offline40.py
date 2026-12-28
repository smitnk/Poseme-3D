from pathlib import Path
import re,base64,gzip,json,subprocess
w=Path(__file__).resolve().parents[1]/'app/src/main/assets/web'
def pack(data):return base64.b64encode(gzip.compress(data,compresslevel=5)).decode()
def blob(path):return 'data:image/png;base64,'+base64.b64encode(path.read_bytes()).decode()
js=subprocess.check_output(['node_modules/.bin/esbuild',str(w/'main.js'),'--bundle','--format=esm','--minify',f'--alias:three={w}/lib/three.module.min.js',f'--alias:three/addons={w}/lib/addons'])
worker=(w/'encode-worker.js').read_text().replace("importScripts('./lib/h264.js');",(w/'lib/h264.js').read_text())
files={p.relative_to(w).as_posix():pack(p.read_bytes()) for p in w.rglob('*') if p.is_file() and (p.suffix in ('.glb','.txt') or 'LICENSE' in p.name)}
files['worker']=pack(worker.encode());files['editor']=pack(js)
imgs={p.relative_to(w).as_posix():blob(p) for p in (w/'thumbs').glob('*.png')}
html=re.sub('<link rel="stylesheet" href="([^"]+)">',lambda m:'<style>'+(w/m[1]).read_text()+'</style>',(w/'index.html').read_text())
inline="""<script type="module">
const files=FILES,images=IMAGES;
function data(key,mime){
 const a=atob(files[key]),b=new Uint8Array(a.length);
 for(let i=0;i<b.length;i++)b[i]=a.charCodeAt(i);
 return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')),{headers:{'Content-Type':mime}});
}
const orig=window.fetch;
window.fetch=(r,...a)=>{
 const url=decodeURIComponent(typeof r==='string'?r:r.url||r.href),k=url.match(/(?:^|\/)((?:models\/|rigs\/)?[^/]+)$/)?.[1];
 if(Object.hasOwn(files,k))return Promise.resolve(data(k,k.endsWith('.glb')?'model/gltf-binary':'text/plain'));
 return orig(r,...a)
};
const image=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
Object.defineProperty(HTMLImageElement.prototype,'src',{...image,set(x){image.set.call(this,images[x]||x)}});
const wr=URL.createObjectURL(await data('worker','text/javascript').blob());
window.Worker=class extends Worker{constructor(s,o){super(s==='./encode-worker.js'?wr:s,o)}};
await import(URL.createObjectURL(await data('editor','text/javascript').blob()));
</script>""".replace('FILES',json.dumps(files)).replace('IMAGES',json.dumps(imgs))
Path('Poseme-4.0-Offline.html').write_text(html.replace('<script type="module" src="./main.js"></script>',inline))
