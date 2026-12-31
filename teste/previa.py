"""Marca um pacote .zpk como "preview": o app Zepp só instala por QR Code pacote de teste. Uso: previa.py entrada saida"""
import io, json, sys, zipfile
def refaz(dados, troca):
    z = zipfile.ZipFile(io.BytesIO(dados)); s = io.BytesIO()
    with zipfile.ZipFile(s, 'w', zipfile.ZIP_DEFLATED) as n:
        for i in z.infolist(): n.writestr(i, troca(i.filename, z.read(i)))
    return s.getvalue()
def app(nome, d):
    if nome != 'app.json': return d
    j = json.loads(d); assert j['packageInfo']['mode'] in ('production', 'preview'); j['packageInfo']['mode'] = 'preview'
    return json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode()
def previa(d): return refaz(d, lambda n, x: refaz(x, app) if n.endswith('.zip') else x)
if __name__ == '__main__': open(sys.argv[2], 'wb').write(previa(open(sys.argv[1], 'rb').read()))
