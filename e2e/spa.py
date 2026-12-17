# Static server for an Expo web export: unknown paths fall back to index.html.
import http.server, os, sys
root, port = sys.argv[1], int(sys.argv[2])
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=root, **k)
    def log_message(s, *a): pass
    def send_head(s):
        p = s.translate_path(s.path)
        if not os.path.exists(p) and not os.path.exists(p + '.html'):
            s.path = '/index.html'
        elif not os.path.exists(p) and os.path.exists(p + '.html'):
            s.path = s.path.split('?')[0] + '.html'
        return super().send_head()
http.server.ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
