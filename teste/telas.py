"""Relógio de mentira: roda data-widget/index.js no navegador, desenha as telas e confere o fluxo."""
import asyncio, base64, os, subprocess, sys
import segno, zxingcpp  # pip install segno zxing-cpp
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SAIDA = sys.argv[1]; os.makedirs(SAIDA, exist_ok=True)
LOJA = bool(os.environ.get('LOJA')); PROVA = 'Prova híbrida' if LOJA else 'HYROX'
MOCK = r'''
const M = globalThis.__M
export const widget = new Proxy({}, {get:(_, k)=>k}), prop = new Proxy({}, {get:(_, k)=>k}), align = new Proxy({}, {get:(_, k)=>k}), text_style = new Proxy({}, {get:(_, k)=>k}), event = new Proxy({}, {get:(_, k)=>k})
export const createWidget = (t, p) => { const w = {t, p:{...p}, on:true, setProperty(k, v){ if(!M.ws.includes(w)) throw Error('widget apagado'); if(k==='MORE') Object.assign(w.p, v); else if(k==='TEXT') w.p.text=v; else throw Error(k)}, setEnable(v){w.on=v}, ev:{}, addEventListener(k,f){ if(M.surdo) throw Error('sem eventos'); w.ev[k]=f }}; for (const [k,v] of Object.entries(p)) if (v===undefined || (typeof v==='number' && isNaN(v))) throw Error(t+' '+k+' invalido'); M.ws.push(w); return w }
export const deleteWidget = (w) => { M.ws = M.ws.filter((x) => x !== w) }
export const px = (v) => Math.round(v * M.w * .88 / 480)
export const SCREEN_SHAPE_ROUND = 1, getDeviceInfo = () => { if (M.semTela) throw Error('sem permissao'); return ({width:M.w, height:M.h, screenShape:M.redondo?1:0}) }
export const getSportData = ({type}, cb) => { if (M.t === null) { cb({code:1}); return false } if (M.semDist && type!=='duration') { cb({code:1}); return false } const h=Math.floor(M.t/3600), m=Math.floor(M.t/60)%60, s=Math.floor(M.t)%60, z=(n)=>String(n).padStart(2,'0'); const v={duration:(h?h+':':'')+z(m)+':'+z(s), distance:(Math.floor(M.d/10)/100).toFixed(2), pace:M.pace||"4'12\""}[type]; setTimeout(()=>cb({code:0, data:JSON.stringify([{[type]:v,name:type}])}),0); return true }
export class HeartRate { getLast(){return 0} getCurrent(){return 171} onCurrentChange(f){M.hr=f} offCurrentChange(){} }
export class Vibrator { setMode(m){this.m=m} start(){M.vib.push([M.t,this.m]);M.tocando=true} stop(){M.tocando=false} }
export const VIBRATOR_SCENE_SHORT_STRONG='bip', VIBRATOR_SCENE_DURATION='longo', VIBRATOR_SCENE_DURATION_LONG='forte'
export const setPageBrightTime=()=>{M.aceso=true}, resetPageBrightTime=()=>{M.aceso=false}, pauseDropWristScreenOff=()=>0, resetDropWristScreenOff=()=>0
export const getLanguage=()=>M.lingua||20, getDistanceUnit=()=>0, DISTANCE_UNIT_IMPERIAL=1
export const localStorage={setItem:(k,v)=>{M.ls[k]=v}, getItem:(k)=>M.ls[k], removeItem:(k)=>{delete M.ls[k]}}
export const BasePage = (o) => ({ ...(M.semRede ? { onInit() { throw Error('zml') } } : {}), httpRequest: (q) => (M.net && globalThis.__http ? globalThis.__http(JSON.stringify(q)).then((x) => JSON.parse(x)) : Promise.reject(Error('sem internet'))), ...o, ...(M.semRede ? { build() {} } : {}) })
'''
open('/tmp/mock.mjs', 'w').write(MOCK)
subprocess.run(['node_modules/.bin/esbuild', 'data-widget/index.js', '--bundle', '--format=iife', '--outfile=/tmp/w.js', '--log-level=error', '--alias:@zeppos/zml/base-page=/tmp/mock.mjs'] + [f'--alias:@zos/{m}=/tmp/mock.mjs' for m in 'ui utils device app-access sensor display settings storage'.split()], check=True)
if LOJA:
    w = open('/tmp/w.js').read(); assert w.count('LOJA = false') == 1; open('/tmp/w.js', 'w').write(w.replace('LOJA = false', 'LOJA = true'))
b = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
HTML = f'''<style>@font-face{{font-family:sora;src:url(data:font/ttf;base64,{b("assets/common.r/fonts/sora.ttf")})}}@font-face{{font-family:numeros;src:url(data:font/ttf;base64,{b("assets/common.r/fonts/numeros.ttf")})}}body{{margin:0;background:#444}}canvas{{display:block}}</style><canvas id=c></canvas>'''
DESENHO = r'''()=>{const M=__M,c=document.getElementById('c');c.width=M.w;c.height=M.h;const x=c.getContext('2d');x.save();x.beginPath();if(M.redondo)x.arc(M.w/2,M.h/2,M.w/2,0,7);else x.roundRect(0,0,M.w,M.h,86);x.clip();x.fillStyle='#000';x.fillRect(0,0,M.w,M.h);
const cor=(n)=>'#'+(n>>>0).toString(16).padStart(6,'0'),fonte=(p)=>p.text_size+'px '+(p.font||'').split('/').pop().replace('.ttf','');M.fora=[];
const fala=(p,cx,cy,w)=>{x.font=fonte(p);x.fillStyle=cor(p.color);x.textAlign='center';x.textBaseline='middle';const ls=String(p.text).split('\n'),lh=p.text_size*1.25;ls.forEach((l,i)=>{const y=cy+(i-(ls.length-1)/2)*lh;const tw=x.measureText(l).width;if(tw>w)M.fora.push(l+' larga');if(M.redondo&&l){const r=M.w/2,dy=Math.max(Math.abs(y-p.text_size*.4-r),Math.abs(y+p.text_size*.4-r)),meia=Math.sqrt(Math.max(0,r*r-dy*dy));if(Math.abs(cx-r)+tw/2>meia-14)M.fora.push(l+' encosta na borda')}const L=p.align_h==='LEFT',R=p.align_h==='RIGHT';x.textAlign=L?'left':R?'right':'center';x.fillText(l,L?p.x:R?p.x+p.w:cx,y)})};
for(const {t,p} of M.ws){if(t==='TEXT')fala(p,p.x+p.w/2,p.y+p.h/2,p.w);else if(t==='BUTTON'){x.fillStyle=cor(p.normal_color);x.beginPath();x.roundRect(p.x,p.y,p.w,p.h,p.radius);x.fill();fala(p,p.x+p.w/2,p.y+p.h/2,p.w)}else if(t==='FILL_RECT'){x.fillStyle=cor(p.color);x.beginPath();x.roundRect(p.x,p.y,p.w,p.h,p.radius);x.fill()}else if(t==='ARC'){x.strokeStyle=cor(p.color);x.lineWidth=p.line_width;x.lineCap='round';x.beginPath();x.arc(p.x+p.w/2,p.y+p.h/2,p.w/2-p.line_width/2,p.start_angle*Math.PI/180,p.end_angle*Math.PI/180);x.stroke()}}
x.restore();return M.fora}'''
def por_qr(arquivo, qrs):
    """O QR Code do relógio: quadradinhos inteiros, no meio do espaço. Confere que uma câmera lê o que está desenhado."""
    im = Image.open(arquivo).convert('RGBA'); d = ImageDraw.Draw(im)
    for p in qrs:
        d.rounded_rectangle((p['bg_x'], p['bg_y'], p['bg_x'] + p['bg_w'] - 1, p['bg_y'] + p['bg_h'] - 1), p['bg_radius'], 'white')
        m = [list(l) for l in segno.make(p['content'], error='m', boost_error=False, micro=False).matrix]; n = len(m); e = p['w'] // n; f = (p['w'] - n * e) // 2
        for i, l in enumerate(m):
            for j, v in enumerate(l):
                if v: d.rectangle((p['x'] + f + j * e, p['y'] + f + i * e, p['x'] + f + (j + 1) * e - 1, p['y'] + f + (i + 1) * e - 1), 'black')
        print('QR', os.path.basename(arquivo), len(p['content']), 'letras', n, 'quadradinhos de', e, 'pontos')
    im.save(arquivo)
    lidos = [x.text for x in zxingcpp.read_barcodes(im.convert('RGB'))]
    assert lidos == [p['content'] for p in qrs], ('a câmera não leu', arquivo, lidos)
SERVIDOR = os.environ.get('SERVIDOR')
import json, urllib.request, urllib.error
async def http(q):
    q = json.loads(q)
    def vai():
        assert q['url'].endswith('/api/amazfit')
        try:
            with urllib.request.urlopen(urllib.request.Request(SERVIDOR, q['body'].encode(), q['headers'], method=q['method'])) as r: return r.status, r.read().decode()
        except urllib.error.HTTPError as e: return e.code, e.read().decode()
    st, corpo = await asyncio.to_thread(vai)
    return json.dumps({'status': st, 'body': corpo})
def sql(q, uid='11111111-1111-1111-1111-111111111111'):
    r = subprocess.run(['psql', '-qAt', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-c', f"set role authenticated; set app.uid='{uid}'; {q}"], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return r.stdout.strip()
async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch(); fotos = []
        for nome, w, h, red in (('balance2', 480, 480, True), ('bip6', 390, 450, False), ('bipmax', 432, 514, False)):
            pg = await br.new_page(viewport={'width': w, 'height': h}); erros = []
            pg.on('console', lambda m: erros.append(m.text)); pg.on('pageerror', lambda e: erros.append(str(e)))
            await pg.clock.install(); await pg.set_content(HTML); await pg.evaluate('Promise.all(["20px sora","20px numeros"].map(f=>document.fonts.load(f)))')
            await pg.evaluate(f'globalThis.__M={{w:{w},h:{h},redondo:{str(red).lower()},ws:[],vib:[],ls:{{}},t:null,d:0}};globalThis.DataWidget=(o)=>__M.o=o')
            js = open('/tmp/w.js').read()
            if SERVIDOR: await pg.expose_function('__http', http)
            await pg.evaluate(js); await pg.evaluate('__M.o.build()')
            async def foto(n):
                fora = await pg.evaluate(DESENHO)
                if fora: print('AVISO', nome, n, fora)
                f = f'{SAIDA}/{nome}-{n}.png'; await pg.screenshot(path=f, omit_background=True); fotos.append(f)
                qrs = await pg.evaluate("__M.ws.filter(w=>w.t==='QRCODE').map(w=>w.p)")
                if qrs: por_qr(f, qrs)
                return [q['content'] for q in qrs]
            async def correr(seg, vel):
                for _ in range(int(seg * 2)):
                    await pg.evaluate(f'__M.t+=.5;__M.d+={vel}*.5'); await pg.clock.run_for(500)
            async def toque(txt, depois=1300):
                if txt in ('TERMINEI', 'FIM DA PROVA') and await pg.evaluate("__M.ws.some(w=>w.p.longpress_func)") and not await pg.evaluate('!!__M.surdo'):
                    assert await tem(txt), txt
                    await pg.evaluate("__M.ws.find(w=>w.p.longpress_func).ev.CLICK_DOWN({x:200,y:400})"); await pg.clock.run_for(1100)
                    if depois: await pg.clock.run_for(depois)
                    return
                ok = await pg.evaluate("""(s)=>{const bs=__M.ws.filter(w=>w.t==='BUTTON');let b=bs.find(w=>w.p.text===s);if(!b){const a=__M.ws.find(w=>w.t==='TEXT'&&String(w.p.text).startsWith(s));b=a&&!a.on&&bs.find(({p})=>a.p.y>=p.y&&a.p.y<p.y+p.h)}if(!b)return false;b.p.click_func();return true}""", txt)
                assert ok, f'sem botão {txt}: ' + str(await pg.evaluate('__M.ws.map(w=>w.p.text).filter(Boolean)'))
                if not getattr(pg, 'contar', False) and await tem('PREPARE-SE'):  # pula a contagem nos outros testes
                    await pg.clock.run_for(1300); await pg.evaluate("__M.vib=[];__M.ws.find(w=>w.p.text==='COMEÇAR JÁ').p.click_func()")
                if depois: await pg.clock.run_for(depois)
            tem = lambda s: pg.evaluate(f'__M.ws.some(w=>String(w.p.text).includes({s!r}))')
            async def reabrir():
                await pg.evaluate('__M.o.onDestroy();__M.ws=[]'); await pg.evaluate(js); await pg.evaluate('__M.o.build()'); await pg.clock.run_for(4500)
            if nome == 'bipmax':  # relógio que nega a tela e/ou a parte de internet: a página não pode ficar preta
                await pg.evaluate('__M.o.onDestroy()')
                for negar in ('semTela', 'semRede'):
                    await pg.evaluate(f"__M.{negar}=true;__M.ws=[]"); await pg.evaluate(js); await pg.evaluate('__M.o.onInit();__M.o.build()'); await pg.clock.run_for(600)
                    assert await pg.evaluate("__M.ws.some(w=>String(w.p.text).includes('Comece'))"), negar
                    await pg.evaluate(f"__M.o.onDestroy();__M.{negar}=false;__M.ws=[]")
                erros.clear(); await pg.evaluate(js); await pg.evaluate('__M.o.build()')
            await pg.clock.run_for(600); await foto('00-espera'); assert await tem('Comece')
            await pg.evaluate('__M.t=5;__M.d=10'); await pg.clock.run_for(1200); await foto('01-inicio')
            await toque('Tiros'); await foto('02-tiros'); await toque('VOLTAR'); await toque('Tiros')
            await toque('Tiros 6', 0); await correr(200, 2.5); await pg.evaluate('__M.hr()'); await correr(1, 2.5); assert await tem('AQUECE')
            await correr(402, 2.5); assert await tem('TIRO 1 DE 6'); await correr(60, 4); await foto('03-tiro')
            await correr(43, 4); assert await tem('RECUPERA'); await correr(40, 1.5)
            await reabrir(); assert await tem('RECUPERA'), 'não voltou de onde estava'
            for _ in range(40):
                if await tem('Treino feito'): break
                await toque('PULAR'); await correr(2, 3)
            await foto('04-fim-tiros'); assert await tem('Treino feito'); await toque('OUTRO TREINO')
            if LOJA: await toque('Tiros'); assert not await tem('Teste'); await toque('VOLTAR')
            else:
                await toque('Tiros'); await pg.evaluate('__M.vib=[]'); await toque('Teste', 0)
                for _ in range(4): await correr(28, 4)
                await correr(40, 4); assert await tem('teste: parou')
                v = await pg.evaluate('__M.vib.map(x=>x[1]).join(" ")')
                assert v == 'forte longo bip bip bip forte longo bip bip bip forte forte', v
                await toque('OUTRO TREINO')
            # HYROX
            await toque(PROVA); await foto('05-hyrox'); await toque('Open masculino ›'); await pg.evaluate('__M.hr()'); assert await tem('Open feminino'); await toque('Open feminino ›'); await toque('Pro masculino ›')
            await reabrir(); await toque(PROVA); assert await tem('Pro feminino'), 'não lembrou a categoria'
            await toque('Pro feminino ›'); await pg.evaluate('__M.vib=[]'); await toque('Prova completa', 0)
            assert await pg.evaluate('__M.tocando'); await correr(2, 3.2); n0 = await pg.evaluate('__M.vib.length')
            await correr(310, 3.2); assert not await pg.evaluate('__M.tocando') and await pg.evaluate('__M.vib.length') == n0, 'vibrou no meio da corrida'; assert await tem('Corrida 1'); assert await tem('1000'), await pg.evaluate('__M.ws.map(w=>w.p.text)'); await foto('06-corrida')
            # esbarrão, dedo que solta antes e dedo que arrasta não terminam a etapa
            seg = "__M.ws.find(w=>w.p.longpress_func)"
            await pg.evaluate(seg + ".ev.CLICK_DOWN({x:200,y:400})"); await pg.clock.run_for(350); await foto('06b-segurando'); await pg.evaluate(seg + ".ev.CLICK_UP({});" + seg + ".p.click_func()"); await pg.clock.run_for(1500); assert await tem('Corrida 1'), 'soltou e trocou'
            await pg.evaluate(seg + ".ev.CLICK_DOWN({x:200,y:400})"); await pg.clock.run_for(300); await pg.evaluate(seg + ".ev.MOVE({x:200,y:300})"); await pg.clock.run_for(1500); assert await tem('Corrida 1'), 'arrastou e trocou'
            ti = await pg.evaluate('__M.t'); await pg.evaluate(seg + ".ev.CLICK_DOWN({x:200,y:400})"); await pg.evaluate('__M.t+=1'); await pg.clock.run_for(1100); assert await tem('SkiErg'), 'segurou e não trocou'
            assert (await pg.evaluate('JSON.parse(__M.ls.guia).p.inicioT')) == int(ti), 'o segundo segurando entrou no tempo'
            await pg.clock.run_for(1300); await toque('DESFAZER'); assert await tem('Corrida 1')
            await toque('TERMINEI'); await pg.evaluate('__M.hr()'); await pg.clock.run_for(600); assert await tem('SkiErg'); await foto('07-desfazer')
            await toque('DESFAZER'); assert await tem('Corrida 1'); await toque('TERMINEI')
            assert await tem('libera em') and not await pg.evaluate("__M.ws.some(w=>w.p.longpress_func)"), 'não travou'
            await toque('TERMINEI'); assert await tem('SkiErg'), 'trava não segurou'
            await correr(7, 0); assert await tem('libera em'); await correr(3, 0); assert not await tem('libera em') and await tem('segure para trocar'), 'não destravou'
            await correr(4, 0); assert not await tem('DESFAZER'); await foto('07b-livre')
            await reabrir(); assert await tem('SkiErg'), 'HYROX não voltou de onde estava'
            for k in range(14):
                await correr(250 + k * 17, 0 if k % 2 == 0 else 3); 
                if await tem('Burpee Broad Jump'): await foto(f'08-estacao{k:02d}')
                await toque('TERMINEI')
            assert await tem('Wall Balls'); await correr(620, 0); await foto('09-ultima')
            await toque('FIM DA PROVA'); assert await tem('Mandou bem'); await toque('DESFAZER'); assert await tem('Wall Balls'); await toque('FIM DA PROVA'); await correr(14, 0)
            await foto('10-fim-hyrox'); assert await pg.evaluate('__M.aceso') is False
            await toque('VER TEMPOS'); await foto('11-tempos1'); await toque('MAIS'); await foto('12-tempos2'); await toque('MAIS'); await foto('13-tempos3'); await toque('FECHAR'); assert await tem('Mandou bem')
            await toque('OUTRO TREINO'); await toque(PROVA); await foto('14-hyrox-com-ultimo'); await toque('ÚLTIMO'); assert await tem('Corrida 1'); await toque('MAIS'); await toque('MAIS'); await toque('FECHAR'); assert await tem('Prova completa')
            # relógio que não avisa o dedo encostando: dois toques
            await pg.evaluate('__M.surdo=true'); await reabrir(); await toque(PROVA); await toque('Prova completa', 0); await correr(20, 3)
            um = "__M.ws.find(w=>w.p.longpress_func).p.click_func()"
            if not await pg.evaluate('!!globalThis.__sentiu'):
                await pg.evaluate(um); await pg.clock.run_for(3000); assert await tem('Corrida 1'), 'um toque trocou'
                await pg.evaluate(um); await pg.clock.run_for(400); await pg.evaluate(um); await pg.clock.run_for(700); assert await tem('SkiErg'), 'dois toques não trocaram'
            await pg.evaluate('__M.surdo=false;__M.ls={};__M.o.onDestroy()'); await pg.evaluate('__M.ls={}')
            # academia: o relógio não informa distância. Só estações, e o cronômetro zera quando começa outro treino.
            await pg.evaluate('__M.semDist=true;__M.t=3'); await reabrir(); await foto('15-academia'); assert not await tem('Tiros'), 'tiros sem distância'
            await toque(PROVA); await toque('Só as estações', 0); await correr(30, 0); await toque('TERMINEI'); assert await tem('Sled Push')
            await pg.evaluate('__M.t=2'); await pg.clock.run_for(1500); assert await tem('FLOWRITMO'), 'treino novo não zerou'
            # treino montado com pace alvo, já baixado no relógio (sem internet)
            bruto = [{'k': 'a:1', 'n': 'Com alvo', 't': 1, 's': [['work', 'Tiro 1 de 12', 1000, None, 250, None, None], ['rest', 'Descanso', None, 90, 750, None, None], ['cooldown', 'Soltar', 500, None, 400, None, None]]}, *[{'k': f'a:{i}', 'n': n, 't': 1, 's': [['work', 'Tiro', 5000, None, 250, None, None]]} for i, n in enumerate(('Sub 22 goianesia', 'Meio HYROX · Open masculino', 'Prova completa · Pro feminino', 'Longão de domingo com a turma'), 2)]]
            pronto = subprocess.run(['node', '--input-type=module', '-e', "import {lerPlanos} from './lib/planos.js';console.log(JSON.stringify({chave:'x',ligado:true,planos:lerPlanos(JSON.parse(process.argv[1]))}))", json.dumps(bruto)], capture_output=True, text=True, check=True).stdout.strip()
            await pg.evaluate('__M.o.onDestroy()'); await pg.evaluate('(n)=>{__M.semDist=false;__M.t=20;__M.d=50;__M.ls={nuvem:n}}', pronto); await reabrir()
            # código de ligar: os 6 números têm que caber; depois liga, atualiza sozinho e avisa quando fica sem internet
            guardado = await pg.evaluate('__M.ls.nuvem'); await pg.evaluate('__M.o.onDestroy()')
            await pg.evaluate('''() => { __M.net = true; __M.ls = {}; __M.cod = 200; __M.pedidos = 0; __M.lig = false; const p = (n) => ({ k: 'a:1', n, t: 1, s: [n.includes('esta') ? ['station', 'SkiErg', null, null, null, '1000 m', 'ski'] : ['work', 'Tiro', 1000, null, 250, null, null]] }); __M.recebidos = []; __M.nome = 'Treino velho'
              globalThis.__http = async (q) => { __M.pedidos++; if (__M.cod === 0) throw Error('rede'); const c = JSON.parse(JSON.parse(q).body); if (__M.cod === 200 && __M.lig) __M.recebidos.push(...(c.resultados || [])); return JSON.stringify({ status: __M.cod, body: __M.cod === 401 ? '{}' : c.acao === 'parear' ? '{"chave":"k","codigo":"888088"}' : JSON.stringify({ ligado: __M.lig, salvos: (c.resultados || []).map((x) => x.id), planos: __M.lig ? [p(__M.nome)] : undefined }) }) } }''')
            async def passar(ms):
                for _ in range(ms // 500): await pg.clock.run_for(500); await asyncio.sleep(0.01)
            await reabrir(); await toque('Meus treinos'); await passar(2000)
            assert await pg.evaluate("__M.ws.filter(w=>['888','088'].includes(w.p.text)).length") == 2, 'código'; await foto('14b-codigo')
            await pg.evaluate('__M.lig=true'); await passar(8000); assert await tem('Treino velho'), 'não ligou'
            await pg.evaluate("__M.nome='Treino novo'"); await passar(17000); assert await tem('Treino novo'), 'não atualizou sozinho'
            await pg.evaluate('__M.cod=0'); await passar(17000); assert await tem('SEM ATUALIZAR') and await tem('Treino novo'); await foto('14c-sem-atualizar')
            # celular longe no fim do treino: avisa, guarda e entrega quando o Zepp volta
            await toque('Treino novo', 0); await correr(3, 4); await toque('PULAR'); await passar(3000)
            assert await tem('Treino feito') and await tem('só no relógio'), 'não avisou que falta enviar'; await foto('14d-falta-enviar')
            await toque('ENVIAR PRO IPHONE'); assert await tem('Aponte a câmera') and await pg.evaluate('__M.aceso'); [c1] = await foto('14e-camera'); assert c1.startswith('https://easytime-henna.vercel.app/a#1.'), c1
            await toque('VOLTAR'); assert await tem('Treino feito') and not await pg.evaluate('__M.aceso')
            # o Zepp voltou com o QR Code na tela: entrega sozinho e a tela sai
            await toque('ENVIAR PRO IPHONE'); await pg.evaluate('__M.cod=200'); await passar(17000); assert await tem('Enviado pro iPhone') and await pg.evaluate('__M.recebidos.length') == 1 and not await pg.evaluate('__M.aceso'), 'não enviou'; await foto('14f-enviado')
            await toque('OUTRO TREINO'); assert not await tem('Enviar treino feito')
            await pg.evaluate("__M.nome='Com estação'"); await toque('Meus treinos'); await passar(17000); await toque('Com estação', 0); await correr(12, 0)
            await pg.evaluate('__M.cod=0'); await toque('FIM DA PROVA'); await passar(3000); assert await tem('ENVIAR PRO IPHONE') and await tem('DESFAZER'); await foto('14g-prova-falta'); await passar(10000); assert await tem('Falta enviar') and await tem('INÍCIO') and not await tem('DESFAZER'); await foto('14g2-prova-falta')
            await toque('VER TEMPOS'); await toque('FECHAR'); await toque('ENVIAR PRO IPHONE'); [c2] = await foto('14h-prova-camera'); await toque('JÁ ENVIEI'); assert await tem('Enviado!'), 'já enviei'
            # leu com a câmera: não cobra mais, mas continua guardado para o Zepp
            await toque('OUTRO TREINO'); assert not await tem('Enviar treino feito') and await pg.evaluate('JSON.parse(__M.ls.fila).length') == 1
            # dois treinos feitos longe do celular: mostra um de cada vez
            for _ in range(2): await toque('Meus treinos'); await toque('Com estação', 0); await correr(12, 0); await toque('FIM DA PROVA'); await passar(13000); await toque('INÍCIO' if await tem('INÍCIO') else 'OUTRO TREINO')
            await reabrir(); await passar(2000); assert await tem('Enviar treino feito'); await foto('14i-inicio-falta')
            await toque('Enviar treino feito'); assert await tem('Com estação') and not await tem('Aponte'); [c3] = await foto('14j-dois'); await toque('JÁ ENVIEI'); [c4] = await foto('14k-dois'); assert len({c1, c2, c3, c4}) == 4 and await tem('Aponte'); await toque('JÁ ENVIEI'); assert await tem('Meus treinos') and not await tem('Enviar treino feito')
            await pg.evaluate('__M.cod=200;__M.recebidos=[]'); await passar(17000); assert await pg.evaluate('__M.recebidos.length') == 3 and await pg.evaluate('__M.ls.fila') == '[]' and await pg.evaluate("__M.recebidos.at(-1).r.l[0][1]") == 'SkiErg', 'não entregou depois'
            await toque('Meus treinos'); await toque('Com estação', 0); await correr(12, 0); await toque('FIM DA PROVA'); await passar(13000); assert await tem('Enviado!'); await foto('14l-prova-enviado'); await toque('OUTRO TREINO'); await toque('Meus treinos')
            await pg.evaluate('__M.cod=401'); await passar(17000); await pg.evaluate('__M.cod=200;__M.lig=false'); await passar(8000); assert await tem('888'), 'desligado não voltou ao código'
            await pg.evaluate('(n)=>{__M.o.onDestroy();__M.net=false;__M.ls={nuvem:n}}', guardado); await reabrir()
            pg.contar = True; await toque('Meus treinos'); await foto('15a-meus'); await toque('MAIS 1/2'); await foto('15aa-meus2'); await toque('MAIS 2/2'); await toque('Com alvo'); await foto('15b-contagem'); assert await tem('PREPARE-SE')
            await toque('CANCELAR'); assert await tem('Com alvo'), 'cancelar não voltou'
            await pg.evaluate('__M.vib=[]'); await toque('Com alvo', 0); await correr(1, 0); assert await tem('PREPARE-SE') and not await pg.evaluate('__M.vib.length')
            await correr(3.5, 0); assert await pg.evaluate('__M.vib.length') == 3, await pg.evaluate('__M.vib'); await correr(1, 0)
            assert await tem('ALVO') and (await pg.evaluate('__M.vib.map(v=>v[1])'))[-1] == 'forte', 'não largou sozinho'
            pg.contar = False; await toque('PULAR'); await toque('PULAR'); await toque('PULAR'); await toque('OUTRO TREINO')
            await toque('Meus treinos'); await toque('Com alvo', 0); await correr(3, 4); await pg.evaluate('__M.hr()'); await correr(20, 4); assert await tem('4:10') and await tem('ALVO') and await tem('171 bpm'); await foto('16-alvo')
            tot = lambda: pg.evaluate("(()=>{const l=__M.ws.findIndex(w=>['tempo total','total'].includes(w.p.text));return __M.ws[l-1].p.text})()")
            assert await tot() in ('0:23', '0:24'), await tot()
            cor = lambda: pg.evaluate("__M.ws.find(w=>w.p.text===(__M.pace||'').replace(\"'\",':').replace('\"','')).p.color")
            for pc, c, f in (("4'38", 0xff8a1f, '18-lento'), ("3'55", 0x4db8ff, '19-rapido'), ("4'12", 0x00f52a, '20-certo')):
                await pg.evaluate('(p)=>{__M.pace=p+String.fromCharCode(34)}', pc); await correr(2, 1); assert await cor() == c, (pc, await cor()); await foto(f)
            modos = lambda: pg.evaluate("__M.vib.map(v=>v[1]).join(' ')")
            for pc, v in (("4'38", 'bip bip'), ("3'55", 'longo'), ("4'12", '')):
                await pg.evaluate('(p)=>{__M.pace=p+String.fromCharCode(34);__M.vib=[]}', pc); await correr(33, 1); assert await modos() == v, (pc, await modos()); assert not await pg.evaluate('__M.tocando')
            await pg.evaluate('__M.pace=null')
            await toque('PULAR'); await correr(2, 2); assert await tem('12:30'); assert await tot() in ('2:09', '2:10'), await tot(); await foto('17-alvo-lento'); await pg.evaluate('__M.t+=3700;__M.d+=1'); await pg.clock.run_for(1200); assert (await tot()).startswith('1:03:'), await tot(); await foto('17b-mais-de-1h'); await toque('PULAR'); await toque('OUTRO TREINO')
            if SERVIDOR:
                async def ate(f, oque, n=60):
                    for _ in range(n):
                        await pg.clock.run_for(500); await asyncio.sleep(.05)
                        if await f(): return
                    raise AssertionError(oque + ': ' + str(await pg.evaluate('JSON.stringify([__M.ls.fila, __M.net, Date.now(), (JSON.parse(__M.ls.nuvem||"{}")).ligado])')) + str(await pg.evaluate('__M.ws.map(w=>w.p.text).filter(Boolean)')))
                sql('select amazfit_desligar()'); subprocess.run(['psql', '-q', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-c', 'delete from amazfit_resultados'], check=True)
                await pg.evaluate('__M.semDist=false;__M.t=20;__M.d=50;__M.ls={}'); await reabrir()
                await toque('Meus treinos'); await ate(lambda: tem('Sem internet'), 'aviso sem internet'); await foto('20-sem-internet')
                await pg.evaluate('__M.net=true'); await ate(lambda: tem('Digite este'), 'código'); await foto('21-codigo')
                cod = await pg.evaluate('JSON.parse(__M.ls.nuvem).codigo')
                assert sql(f"select amazfit_ligar('{cod}')") == 'ok'
                await ate(lambda: tem('Relógio ligado'), 'ligar'); await foto('22-ligado')
                ps = open('/tmp/planos.json').read().replace("'", "''")
                assert sql(f"select amazfit_salvar('{ps}')") == 't'
                await toque('VOLTAR'); await toque('Meus treinos'); await ate(lambda: tem('HYROX do box'), 'treinos do iPhone'); await foto('23-lista'); await toque('MAIS 1/2'); await foto('24-lista2'); await toque('MAIS 2/2')
                res = lambda: json.loads(sql("select coalesce(json_agg(dados order by id), '[]') from amazfit_resultados"))
                antes = len(res())
                # HYROX montado: 3 corridas e 3 estações, internet cai no meio
                await toque('HYROX do box', 0); await correr(150, 4); assert await tem('Corrida 1') and await tem('600 m'); await foto('25-meu-hyrox'); await toque('TERMINEI')
                await correr(100, 0); await toque('TERMINEI'); await pg.evaluate('__M.net=false'); await correr(150, 4); await toque('TERMINEI'); assert await tem('Assault Bike') and await tem('40 cal'); await foto('26-bike'); await correr(60, 0)
                await reabrir(); assert await tem('Assault Bike'), 'treino montado não voltou'
                await toque('TERMINEI'); await correr(100, 4); await toque('TERMINEI'); await correr(70, 0); await pg.evaluate('__M.net=true'); await toque('FIM DA PROVA')
                async def chegou(): r = res(); return len(r) == antes + 1 and r[-1]['feito'] and len(r[-1]['r']['l']) == 6
                await ate(chegou, 'resultado do HYROX montado'); open('/tmp/res_hyrox.json', 'w').write(json.dumps(res()[-1]))
                await toque('OUTRO TREINO') if await tem('OUTRO') else await correr(14, 0)
                if not await tem('Meus treinos'): await toque('OUTRO TREINO')
                await pg.clock.run_for(2000); await asyncio.sleep(1.1)
                # tiros montados, com descanso por distância
                await toque('Meus treinos'); await ate(lambda: tem('2 de 200'), 'lista'); await toque('2 de 200', 0); await correr(30, 2); assert await tem('AQUECIMENTO'); await correr(35, 3); assert await tem('TIRO 1 DE 2') and await tem('4:10') and await tem('ALVO'), await pg.evaluate('__M.ws.map(w=>w.p.text)'); await foto('27-tiro-alvo')
                await correr(52, 4); assert await tem('DESCANSO'); await correr(85, 4); 
                assert await tem('Treino feito'), await pg.evaluate('__M.ws.map(w=>w.p.text)')
                async def chegou2(): r = res(); return len(r) == antes + 2 and r[-1]['feito'] and len(r[-1]['r']['l']) == 4
                await ate(chegou2, 'resultado dos tiros'); open('/tmp/res_tiros.json', 'w').write(json.dumps(res()[-1]))
                assert await pg.evaluate("__M.ls.fila") == '[]', 'fila não esvaziou'
                # desligou no iPhone: o relógio percebe e pede código novo
                sql('select amazfit_desligar()'); await toque('OUTRO TREINO'); await toque('Meus treinos'); await ate(lambda: tem('Digite este'), 'código novo')
                assert sql('select count(*) from amazfit_resultados', '22222222-2222-2222-2222-222222222222') == '0', 'outro atleta leu'
            erros = [e for e in erros if 'sem eventos' not in e]; assert not erros, erros
        await br.close()
        n = 8; folha = Image.new('RGB', (n * 500, 490 * ((len(fotos) + 7) // 8)), (60, 60, 60))
        for i, f in enumerate(fotos): im = Image.open(f); folha.paste(im, ((i % n) * 500 + 10, (i // n) * 490 + 5))
        folha.save(f'{SAIDA}/folha.png')
asyncio.run(main())
