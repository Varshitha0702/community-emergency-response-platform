import http.server
import socketserver
import webbrowser
import os
import sys

PORT = 5173

class DevServerHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        frontend_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'frontend')
        directory = frontend_dir if os.path.exists(frontend_dir) else None
        super().__init__(*args, directory=directory, **kwargs)

    def do_GET(self):
        # Route root requests to app.html
        if self.path == '/' or self.path == '/index.html':
            self.path = '/app.html'
        return super().do_GET()

    def end_headers(self):
        # Enable CORS and caching headers for smooth browser interaction
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PATCH, DELETE')
        self.send_header('Access-Control-Allow-Headers', '*')
        super().end_headers()

if __name__ == '__main__':
    workspace_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(workspace_dir)

    # Allow port reuse so restarting server is instant
    socketserver.TCPServer.allow_reuse_address = True

    try:
        with socketserver.TCPServer(('127.0.0.1', PORT), DevServerHandler) as httpd:
            print(f"[DEV SERVER] Serving Community Emergency Response Platform on http://127.0.0.1:{PORT}")
            print(f"[DEV SERVER] Open your browser at: http://localhost:{PORT}/")
            sys.stdout.flush()
            httpd.serve_forever()
    except Exception as e:
        print(f"[DEV SERVER ERROR] {e}")
        sys.exit(1)

