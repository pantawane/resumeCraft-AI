"""Exercise only the disposable staging stack, using a fresh Chrome profile."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright
from check_journey import check_journey


class Frontend(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith(('/app', '/view/', '/login', '/register')):
            self.path = '/index.html'
        super().do_GET()

    def log_message(self, *args):
        pass


def main():
    root = 'http://127.0.0.1:15178'
    api = 'http://127.0.0.1:15008/api/'
    folder = Path('.local-data/phase2-ui')
    if not (folder / 'index.html').is_file():
        raise RuntimeError('Build the staging client first.')
    handler = partial(Frontend, directory=str(folder))
    with ThreadingHTTPServer(('127.0.0.1', 15178), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(channel='chrome', headless=True)
                context = browser.new_context(viewport=dict(width=1440, height=990), service_workers='block')
                context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(
                    (root + '/', api, 'blob:', 'data:')) else r.abort())
                check_journey(browser, context, root, api)
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
