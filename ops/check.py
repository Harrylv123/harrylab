"""Local smoke test, with external network requests blocked."""
import shutil
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

class Static(SimpleHTTPRequestHandler):
    def __init__(self,*args):
        super().__init__(*args,directory=str(Path(__file__).resolve().parents[1]))

    def copyfile(self,source,output):
        try: super().copyfile(source,output)
        except (BrokenPipeError,ConnectionResetError): pass

    def log_message(self,*args):
        pass

with ThreadingHTTPServer(('127.0.0.1',0),Static) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}/'
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(viewport={'width':390,'height':844})
    page.route('**/*',lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    for path,title in [('','HarryLab'),('xiaohai','小海'),('everkeep','EverKeep'),('visioncut','映策')]:
        response = page.goto(base+(path+'/' if path else ''),wait_until='domcontentloaded')
        assert response.ok and title in page.title(),path
        print('PASS',page.title(),response.status)
    page.click('#snow-sample')
    expect(page.locator('#topic')).to_have_value('紫禁城雪景')
    page.select_option('#review-mode','visual')
    page.click('#run')
    expect(page.locator('#report')).to_contain_text('全片分段检查',timeout=60000)
    expect(page.locator('#download')).to_be_visible()
    print('PASS 雪景诊断',page.locator('#report').inner_text()[:80])
    if page.is_visible('#trend-refresh'):
        with page.expect_response('**/api/trends') as result:
            page.click('#trend-refresh')
        print('热榜 HTTP',result.value.status)
        if not result.value.ok:
            expect(page.locator('#trend-status')).to_contain_text('未成功')
        print(page.inner_text('#trend-status'))
    else:
        print('无刷新按钮',page.inner_text('#trend-status'))
    browser.close()
    server.shutdown()
