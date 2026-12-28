import http.server,os,subprocess,base64
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(s):
        n=s.path.strip('/').split('?')[0]
        subprocess.run(['xcrun','simctl','io',os.environ['ID'],'screenshot',f"telas/{os.environ['PRE']}-{n}.png"])
        if n in ('todo','pesado1'): subprocess.run('P=$(pgrep -x FLOWRITMO|head -1); sample $P 2 -file telas/sample-%s.txt; ps -o %%cpu,time -p $P > telas/cpu-%s.txt'%(n,n),shell=True)
        s.send_response(200);s.end_headers();s.wfile.write(b'ok')
    def do_POST(s):
        n=s.path.strip('/').split('?')[0]; b=s.rfile.read(int(s.headers['Content-Length']))
        open(f'telas/export-{n}.png','wb').write(base64.b64decode(b))
        s.send_response(200);s.end_headers();s.wfile.write(b'ok')
    def log_message(s,*a): pass
http.server.HTTPServer(('127.0.0.1',8099),H).serve_forever()
