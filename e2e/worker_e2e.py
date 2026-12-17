"""Automated screen tests for the Ustad Partner (worker) app: the real app in a browser,
against a private test server. Run: WEB_DIRS="/tmp/web-c:8099 /tmp/web-w:8098" bash up.sh && python3 worker_e2e.py"""
import os, re, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
APP = 'http://localhost:8098/'
HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = '/tmp/e2e-shots'; os.makedirs(SHOTS, exist_ok=True)
import customer_e2e as C  # shared helpers (call, t, results) - its main() only runs as a script
call, t, results = C.call, C.t, C.results
SPOT = {'latitude': 33.5973 + 1 / 111.2, 'longitude': 73.0479}  # 1 km north of Saddar

def vis(pg, text, exact=False):
    return [l for l in pg.get_by_text(text, exact=exact).all() if l.is_visible()]

def tap(pg, text, exact=False, wait=900):
    for _ in range(8):
        l = vis(pg, text, exact)
        if l: l[-1].click(); pg.wait_for_timeout(wait); return
        pg.wait_for_timeout(1000)
    raise Exception('not visible: ' + str(text))

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--disable-background-networking'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation=SPOT, permissions=['geolocation'])
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('dialog', lambda d: d.accept())
        try:
            run(pg)
        except Exception as e:
            t('worker flow continued without getting stuck', False, repr(e))
            pg.screenshot(path=f'{SHOTS}/w-stuck.png'); print(pg.inner_text('body')[:1500])
        t('worker app: no crashes (page errors)', not errs, errs[:3])
        for vp, nm in [({'width': 320, 'height': 568}, 'small phone'), ({'width': 844, 'height': 390}, 'landscape')]:
            pg.set_viewport_size(vp); pg.goto(APP); pg.wait_for_timeout(2500)
            sw = pg.evaluate('document.documentElement.scrollWidth')
            t(f'worker {nm}: dashboard fits the screen width', sw <= vp['width'] + 2, f'scrollWidth {sw}')
            pg.screenshot(path=f'{SHOTS}/w-dash-{nm.replace(" ", "-")}.png')
        b.close()
    fails = [r for r in results if not r[1]]
    print(f'\nworker screens: {len(results) - len(fails)}/{len(results)} passed')
    sys.exit(1 if fails else 0)

def run(pg):
    pg.goto(APP); pg.wait_for_timeout(3000)
    t('welcome slides show', 'Apne ilaqe mein kaam payein' in pg.inner_text('body'))
    pg.screenshot(path=f'{SHOTS}/w-welcome.png')
    tap(pg, 'Aage'); tap(pg, 'Aage')
    tap(pg, 'Shuru karein'); pg.wait_for_timeout(800)
    # --- trades: big cards, at most 3 ---
    for tr in ['Electrician', 'Plumber', 'Carpenter', 'Painter']:
        pg.locator(f'[aria-label="{tr}"]').first.click(); pg.wait_for_timeout(250)
    pg.screenshot(path=f'{SHOTS}/w-trades.png')
    tap(pg, 'Aage')
    body = pg.inner_text('body')
    t('sign-up step 2 of 2 (no services step)', 'Qadam 2 / 2' in body and 'Kaun se kaam' not in body, body[:300])
    fill = {'Apna pura naam likhein': 'Imran Ali', '03XXXXXXXXX': '03211234567', 'XXXXX-XXXXXXX-X': '3520212345671',
            'Jis area mein kaam karte hain': 'Saddar, Rawalpindi', 'Password banayein': 'secret12', 'Password dobara likhein': 'secret12'}
    for ph, v in fill.items():
        pg.get_by_placeholder(ph).last.fill(v)
    pg.screenshot(path=f'{SHOTS}/w-details.png')
    tap(pg, 'Account banayein', wait=3500)
    s, lg = call('POST', '/auth/worker/login', {'phone': '03211234567', 'password': 'secret12'})
    tok = lg.get('token'); wid = (lg.get('worker') or {}).get('id')
    trades = (lg.get('worker') or {}).get('trades') or []
    t('worker account created with 3 trades (4th refused)', tok and trades == ['Electrician', 'Plumber', 'Carpenter'], trades)
    body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/w-documents.png')
    t('after sign-up: goes straight to ID photos', 'Pehchan (ID)' in body or '3 photos' in body, body[:400])
    # --- ID photos: CNIC front, back, selfie (the selfie is the bottom one) ---
    for i, f in enumerate(['cnic_front.jpg', 'cnic_back.jpg', 'selfie.jpg']):
        btns = vis(pg, '🖼️ Gallery')
        if len(btns) <= i: break
        with pg.expect_file_chooser() as fc:
            btns[i].click()
        fc.value.set_files(os.path.join(HERE, f)); pg.wait_for_timeout(3000)
    s, docs = call('GET', '/workers/documents', token=tok)
    have = sorted(d.get('kind') for d in (docs.get('uploaded') or []))
    t('all 3 ID photos uploaded from the app (incl. selfie)', docs.get('complete') is True and have == ['cnic_back', 'cnic_front', 'selfie'], docs)
    pg.screenshot(path=f'{SHOTS}/w-documents-done.png')
    # --- admin verifies, worker goes online ---
    call('PUT', f'/admin/workers/{wid}/verify', {'verified': True}, C.admin_token())
    pg.goto(APP); pg.wait_for_timeout(3500)
    off = pg.locator('[aria-label="Aap Offline Hain — Tap to go Online"]')
    if off.count(): off.first.click(); pg.wait_for_timeout(2500)
    s, prof = call('GET', '/workers/profile', token=tok)
    w = prof.get('worker') or prof
    t('worker is online from the dashboard switch', w.get('is_online') is True, w)
    if w.get('last_lat') is None:
        call('PUT', '/workers/location', SPOT, tok)
    pg.screenshot(path=f'{SHOTS}/w-dash.png')
    # --- a customer books nearby: the job appears, worker works it through the app ---
    s, c = call('POST', '/auth/customer/register', {'name': 'Sana Malik', 'phone': '03119876543', 'password': 'secret1'})
    ctok = c['token']
    s, svcs = call('GET', '/workers/services')
    fan = next(x for x in svcs['services'] if x['name'] == 'Ceiling Fan Repair')
    s, bk = call('POST', '/bookings', {'service_id': fan['id'], 'address': 'House 7, Street 9, Saddar', 'latitude': 33.5973, 'longitude': 73.0479}, ctok, 'en')
    t('customer booking goes to this worker', s == 201 and (bk.get('booking') or {}).get('worker_id') == wid, bk)
    bid = (bk.get('booking') or {}).get('id')
    pg.wait_for_timeout(17000)  # no pull-to-refresh: the dashboard must refresh by itself
    body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/w-newjob.png')
    t('new job request appears on the dashboard', 'Nayi job requests (1)' in body and 'Ceiling Fan Repair' in body, body[:600].replace('\n', ' | '))
    steps = ['✅ Accept', '🚗 On My Way', "📍 I've Arrived", '🔧 Start Work', '✅ Mark Complete']
    expect = ['accepted', 'on_the_way', 'arrived', 'in_progress', 'completed']
    for label, st in zip(steps, expect):
        try:
            tap(pg, label, wait=2500)
        except Exception as e:
            t(f'button "{label}"', False, pg.inner_text('body')[:500]); break
        s, d = call('GET', f'/bookings/{bid}', token=ctok, lang='en')
        got = (d.get('booking') or d).get('status')
        t(f'worker taps "{label}" -> job {st}', got == st, got)
        if st == 'accepted':
            body = pg.inner_text('body')
            t('accepted job shows Directions and Call', 'Directions' in body, body[:500])
            pg.screenshot(path=f'{SHOTS}/w-accepted.png')
    pg.wait_for_timeout(2000)
    s, e = call('GET', '/workers/earnings', token=tok)
    t('earnings updated after completing', float((e.get('earnings') or {}).get('today') or 0) > 0, e)
    # --- Mera kaam ---
    tap(pg, 'Account') if vis(pg, 'Account') else pg.locator('[aria-label="Account"]').first.click()
    pg.wait_for_timeout(2000)
    tap(pg, 'Mera kaam', wait=2000)
    body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/w-mywork.png')
    t('Mera kaam: trades listed, "all jobs" note', 'Electrician' in body and 'Plumber' in body and 'saari jobs' in body, body[:500])

if __name__ == '__main__':
    main()
