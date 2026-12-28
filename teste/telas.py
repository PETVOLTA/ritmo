"""Relógio de mentira: roda data-widget/index.js no navegador, desenha as telas e confere o fluxo."""
import asyncio, base64, os, subprocess, sys
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SAIDA = sys.argv[1]; os.makedirs(SAIDA, exist_ok=True)
MOCK = r'''
const M = globalThis.__M
export const widget = new Proxy({}, {get:(_, k)=>k}), prop = new Proxy({}, {get:(_, k)=>k}), align = new Proxy({}, {get:(_, k)=>k}), text_style = new Proxy({}, {get:(_, k)=>k})
export const createWidget = (t, p) => { const w = {t, p:{...p}, on:true, setProperty(k, v){ if(!M.ws.includes(w)) throw Error('widget apagado'); if(k==='MORE') Object.assign(w.p, v); else if(k==='TEXT') w.p.text=v; else throw Error(k)}, setEnable(v){w.on=v}}; for (const [k,v] of Object.entries(p)) if (v===undefined || (typeof v==='number' && isNaN(v))) throw Error(t+' '+k+' invalido'); M.ws.push(w); return w }
export const deleteWidget = (w) => { M.ws = M.ws.filter((x) => x !== w) }
export const px = (v) => Math.round(v * M.w / 480)
export const SCREEN_SHAPE_ROUND = 1, getDeviceInfo = () => ({width:M.w, height:M.h, screenShape:M.redondo?1:0})
export const getSportData = ({type}, cb) => { if (M.t === null) { cb({code:1}); return false } const h=Math.floor(M.t/3600), m=Math.floor(M.t/60)%60, s=Math.floor(M.t)%60, z=(n)=>String(n).padStart(2,'0'); const v={duration:(h?h+':':'')+z(m)+':'+z(s), distance:(Math.floor(M.d/10)/100).toFixed(2), pace:"4'12\""}[type]; setTimeout(()=>cb({code:0, data:JSON.stringify([{[type]:v,name:type}])}),0); return true }
export class HeartRate { getLast(){return 0} getCurrent(){return 171} onCurrentChange(f){M.hr=f} offCurrentChange(){} }
export class Vibrator { setMode(m){this.m=m} start(){M.vib.push([M.t,this.m])} stop(){} }
export const VIBRATOR_SCENE_SHORT_STRONG='bip', VIBRATOR_SCENE_DURATION='longo', VIBRATOR_SCENE_STRONG_REMINDER='forte'
export const setPageBrightTime=()=>{M.aceso=true}, resetPageBrightTime=()=>{M.aceso=false}, pauseDropWristScreenOff=()=>0, resetDropWristScreenOff=()=>0
export const getDistanceUnit=()=>0, DISTANCE_UNIT_IMPERIAL=1
export const localStorage={setItem:(k,v)=>{M.ls[k]=v}, getItem:(k)=>M.ls[k], removeItem:(k)=>{delete M.ls[k]}}
'''
open('/tmp/mock.mjs', 'w').write(MOCK)
subprocess.run(['node_modules/.bin/esbuild', 'data-widget/index.js', '--bundle', '--format=iife', '--outfile=/tmp/w.js', '--log-level=error'] + [f'--alias:@zos/{m}=/tmp/mock.mjs' for m in 'ui utils device app-access sensor display settings storage'.split()], check=True)
b = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
HTML = f'''<style>@font-face{{font-family:sora;src:url(data:font/ttf;base64,{b("assets/common.r/fonts/sora.ttf")})}}@font-face{{font-family:numeros;src:url(data:font/ttf;base64,{b("assets/common.r/fonts/numeros.ttf")})}}body{{margin:0;background:#444}}canvas{{display:block}}</style><canvas id=c></canvas>'''
DESENHO = r'''()=>{const M=__M,c=document.getElementById('c');c.width=M.w;c.height=M.h;const x=c.getContext('2d');x.save();x.beginPath();if(M.redondo)x.arc(M.w/2,M.h/2,M.w/2,0,7);else x.roundRect(0,0,M.w,M.h,86);x.clip();x.fillStyle='#000';x.fillRect(0,0,M.w,M.h);
const cor=(n)=>'#'+(n>>>0).toString(16).padStart(6,'0'),fonte=(p)=>p.text_size+'px '+(p.font||'').split('/').pop().replace('.ttf','');M.fora=[];
const fala=(p,cx,cy,w)=>{x.font=fonte(p);x.fillStyle=cor(p.color);x.textAlign='center';x.textBaseline='middle';const ls=String(p.text).split('\n'),lh=p.text_size*1.25;ls.forEach((l,i)=>{const y=cy+(i-(ls.length-1)/2)*lh;const tw=x.measureText(l).width;if(tw>w)M.fora.push(l+' larga');if(M.redondo&&l){const r=M.w/2,dy=Math.max(Math.abs(y-p.text_size*.4-r),Math.abs(y+p.text_size*.4-r)),meia=Math.sqrt(Math.max(0,r*r-dy*dy));if(Math.abs(cx-r)+tw/2>meia-14)M.fora.push(l+' encosta na borda')}x.fillText(l,cx,y)})};
for(const {t,p} of M.ws){if(t==='TEXT')fala(p,p.x+p.w/2,p.y+p.h/2,p.w);else if(t==='BUTTON'){x.fillStyle=cor(p.normal_color);x.beginPath();x.roundRect(p.x,p.y,p.w,p.h,p.radius);x.fill();fala(p,p.x+p.w/2,p.y+p.h/2,p.w)}else if(t==='FILL_RECT'){x.fillStyle=cor(p.color);x.beginPath();x.roundRect(p.x,p.y,p.w,p.h,p.radius);x.fill()}else if(t==='ARC'){x.strokeStyle=cor(p.color);x.lineWidth=p.line_width;x.lineCap='round';x.beginPath();x.arc(p.x+p.w/2,p.y+p.h/2,p.w/2-p.line_width/2,p.start_angle*Math.PI/180,p.end_angle*Math.PI/180);x.stroke()}}
x.restore();return M.fora}'''
async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch(); fotos = []
        for nome, w, h, red in (('balance2', 480, 480, True), ('bip6', 390, 450, False)):
            pg = await br.new_page(viewport={'width': w, 'height': h}); erros = []
            pg.on('console', lambda m: erros.append(m.text)); pg.on('pageerror', lambda e: erros.append(str(e)))
            await pg.clock.install(); await pg.set_content(HTML); await pg.evaluate('Promise.all(["20px sora","20px numeros"].map(f=>document.fonts.load(f)))')
            await pg.evaluate(f'globalThis.__M={{w:{w},h:{h},redondo:{str(red).lower()},ws:[],vib:[],ls:{{}},t:null,d:0}};globalThis.DataWidget=(o)=>__M.o=o')
            js = open('/tmp/w.js').read()
            await pg.evaluate(js); await pg.evaluate('__M.o.build()')
            async def foto(n):
                fora = await pg.evaluate(DESENHO)
                if fora: print('AVISO', nome, n, fora)
                f = f'{SAIDA}/{nome}-{n}.png'; await pg.screenshot(path=f, omit_background=True); fotos.append(f)
            async def correr(seg, vel):
                for _ in range(int(seg * 2)):
                    await pg.evaluate(f'__M.t+=.5;__M.d+={vel}*.5'); await pg.clock.run_for(500)
            toque = lambda i: pg.evaluate(f'__M.ws.filter(w=>w.t==="BUTTON")[{i}].p.click_func()')
            tem = lambda s: pg.evaluate(f'__M.ws.some(w=>String(w.p.text).includes({s!r}))')
            await pg.clock.run_for(600); await foto('0-espera'); assert await tem('Comece')
            await pg.evaluate('__M.t=5;__M.d=10'); await pg.clock.run_for(1200); await foto('1-escolher')
            await toque(1); await correr(200, 2.5); await pg.evaluate('__M.hr()'); await correr(1, 2.5); assert await tem('AQUECE'); await foto('2-aquece')
            await correr(402, 2.5); assert await tem('TIRO 1 DE 6'); await correr(60, 4); await foto('3-tiro')
            await correr(43, 4); assert await tem('RECUPERA'); await correr(40, 1.5); await foto('4-recupera')
            # o relógio fecha a página e abre de novo: tem que voltar no mesmo ponto
            await pg.evaluate('__M.o.onDestroy();__M.ws=[]'); await pg.evaluate(js); await pg.evaluate('__M.o.build()'); await pg.clock.run_for(1200)
            assert await tem('RECUPERA'), 'não voltou de onde estava'
            for _ in range(40):
                if await tem('Treino feito'): break
                await toque(0); await correr(2, 3)
            await foto('5-fim'); assert await tem('Treino feito')
            await toque(0); await pg.clock.run_for(600); assert await tem('Tiros 6'), 'não voltou à lista'
            await pg.clock.run_for(1500); await pg.evaluate('__M.vib=[]'); await toque(0)
            for _ in range(4): await correr(28, 4)
            await correr(40, 4); assert await tem('teste: parou'), 'teste rápido não terminou'; await foto('6-fim-teste')
            v = await pg.evaluate('__M.vib.map(x=>x[1]).join(" ")'); print(nome, 'vibrações do teste rápido:', v)
            assert v == 'forte longo bip bip bip forte longo bip bip bip forte forte', v
            assert not erros, erros
        await br.close()
        from PIL import Image
        n = len(fotos) // 2; folha = Image.new('RGB', (n * 500, 980), (60, 60, 60))
        for i, f in enumerate(fotos): im = Image.open(f); folha.paste(im, ((i % n) * 500 + 10, (i // n) * 490 + 5))
        folha.save(f'{SAIDA}/folha.png')
asyncio.run(main())
