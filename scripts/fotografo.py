import http.server,os,subprocess
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        n="".join(c for c in self.path if c.isalnum() or c=="-")
        subprocess.run(["xcrun","simctl","io",os.environ["ID"],"screenshot",f"telas/{os.environ['PRE']}-{n}.png"])
        if n=="sair": subprocess.run(["xcrun","simctl","launch",os.environ["ID"],"com.apple.Preferences"])
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
http.server.ThreadingHTTPServer(("127.0.0.1",8099),H).serve_forever()
