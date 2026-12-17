"""Automated screen tests for the Ustad customer app (the real app, running in a browser
against a private test server). Run: bash up.sh && python3 customer_e2e.py"""
import json, re, sys, time, urllib.request
from playwright.sync_api import sync_playwright

APP = 'http://localhost:8099/'
API = 'http://localhost:5099/api'
HOME = {'latitude': 33.5973, 'longitude': 73.0479}  # Saddar, Rawalpindi
results = []
SHOTS = '/tmp/e2e-shots'
import os; os.makedirs(SHOTS, exist_ok=True)

def t(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '   ' + str(detail)[:300]))

def call(method, path, body=None, token=None, lang=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None)
    req.add_header('Content-Type', 'application/json')
    if token: req.add_header('Authorization', 'Bearer ' + token)
    if lang: req.add_header('X-Lang', lang)
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')

ADMIN = None
def admin_token():
    global ADMIN
    if not ADMIN:
        s, b = call('POST', '/admin-auth/login', {'email': 'a@b.c', 'password': 'pw'})
        ADMIN = b.get('token')
    return ADMIN

def make_worker(name, phone, trades, km_north):
    s, b = call('POST', '/auth/worker/register', {'name': name, 'phone': phone, 'password': 'secret1', 'trades': trades, 'cnic': '35202-12345' + phone[-2:] + '-1'})
    tok, wid = b['token'], b['worker']['id']
    call('PUT', f'/admin/workers/{wid}/verify', {'verified': True}, admin_token())
    call('PUT', '/workers/location', {'latitude': HOME['latitude'] + km_north / 111.2, 'longitude': HOME['longitude']}, tok)
    s, p = call('GET', '/workers/profile', token=tok)
    if not (p.get('worker') or p).get('is_online'):
        call('PUT', '/workers/toggle-online', {'is_online': True}, tok)
    return tok, wid

# Words that only appear in Roman Urdu text: if any shows on a customer screen, a
# translation is missing.
ROMAN = re.compile(r'\b(aap|aapka|aapki|hai|hain|karein|kijiye|nahi|kaam|mein|liye|wala|gaya|gayi|raha|rahi|abhi|baad|pehle|chunein|dekhein|likhein|mukammal|intezar|shukriya)\b', re.I)
URDU = re.compile(r'[\u0600-\u06FF]')
def english_only(pg, where):
    txt = pg.inner_text('body')
    bad = sorted(set(m.group(0) for m in ROMAN.finditer(txt)))
    t(f'English only: {where}', not bad and not URDU.search(txt), f'found {bad} in: ' + txt[:400].replace('\n', ' | '))

def visible_inputs(pg):
    return [i for i in pg.locator('input, textarea').all() if i.is_visible()]

def tap(pg, text, exact=False, timeout=8000):
    loc = pg.get_by_text(text, exact=exact)
    loc = [l for l in loc.all() if l.is_visible()]
    if not loc:
        pg.wait_for_timeout(1000)
        loc = [l for l in pg.get_by_text(text, exact=exact).all() if l.is_visible()]
    if not loc: raise Exception('not visible: ' + text)
    loc[-1].click(); pg.wait_for_timeout(900)

def main():
    w_elec, w_elec_id = make_worker('Imran Ali', '03220000001', ['Electrician'], 1)
    w_plum, _ = make_worker('Naveed Khan', '03220000002', ['Plumber'], 2)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--disable-background-networking'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation=HOME, permissions=['geolocation'], locale='en-US')
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('dialog', lambda d: d.accept())
        try:
            run(pg, w_elec, w_elec_id, w_plum)
        except Exception as e:
            t('flow continued without getting stuck', False, repr(e))
            pg.screenshot(path=f'{SHOTS}/stuck.png'); print(pg.inner_text('body')[:1500])
        t('no app crashes (page errors)', not errs, errs[:3])
        # Small phone + landscape still usable
        for vp, nm in [({'width': 320, 'height': 568}, 'small phone'), ({'width': 844, 'height': 390}, 'landscape')]:
            pg.set_viewport_size(vp); pg.goto(APP); pg.wait_for_timeout(2500)
            sw = pg.evaluate('document.documentElement.scrollWidth')
            t(f'{nm}: home fits the screen width', sw <= vp['width'] + 2, f'scrollWidth {sw}')
            pg.screenshot(path=f'{SHOTS}/home-{nm.replace(" ", "-")}.png')
        b.close()
    fails = [r for r in results if not r[1]]
    print(f'\ncustomer screens: {len(results) - len(fails)}/{len(results)} passed')
    sys.exit(1 if fails else 0)

def run(pg, w_elec, w_elec_id, w_plum):
    pg.goto(APP); pg.wait_for_timeout(3000)
    body = pg.inner_text('body')
    t('login screen: "Ustad" logo, no language buttons', 'Ustad' in body and 'Roman Urdu' not in body and 'اردو' not in body)
    english_only(pg, 'login')
    # --- sign up ---
    tap(pg, 'No account? Sign up')
    ins = visible_inputs(pg)
    ins[0].fill('Ahmed Raza'); ins[1].fill('03001234567'); ins[2].fill('secret12'); ins[3].fill('secret12')
    english_only(pg, 'sign up')
    pg.screenshot(path=f'{SHOTS}/signup.png')
    tap(pg, 'Sign up', exact=True); pg.wait_for_timeout(2500)
    pg.screenshot(path=f'{SHOTS}/home.png')
    body = pg.inner_text('body')
    t('signed up and landed on home', 'Ahmed' in body or 'Hello' in body or 'Hi' in body, body[:300])
    english_only(pg, 'home')
    t('home: trade categories shown', all(x in body for x in ['Electrician', 'Plumber']), body[:500])
    # --- search ---
    s = [i for i in visible_inputs(pg)]
    if s:
        s[0].fill('fan'); pg.wait_for_timeout(1200)
        body = pg.inner_text('body')
        t('search "fan" finds fan services', 'Fan' in body, body[:400])
        pg.screenshot(path=f'{SHOTS}/search.png')
        s[0].fill(''); pg.wait_for_timeout(800)
    else:
        t('search box on home', False)
    # --- category page ---
    tap(pg, 'Electrician', exact=True); pg.wait_for_timeout(1500)
    body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/category.png')
    t('category page lists electrician services with prices', 'Ceiling Fan Repair' in body and 'Rs' in body or 'PKR' in body, body[:500])
    english_only(pg, 'category')
    # --- book a standard job ---
    tap(pg, 'Ceiling Fan Repair'); pg.wait_for_timeout(2000)
    body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/book.png')
    english_only(pg, 'booking form')
    t('booking form: online workers near you shown', 'online near you' in body, body[:300])
    t('booking form: cash on completion, total price', 'Cash payment on completion' in body and 'Total' in body)
    addr = [i for i in visible_inputs(pg) if (i.get_attribute('placeholder') or '').lower().find('address') >= 0 or (i.get_attribute('placeholder') or '').lower().find('house') >= 0]
    if not addr:
        addr = [visible_inputs(pg)[0]]
    addr[0].fill('House 12, Street 4, Saddar')
    tap(pg, 'Confirm Booking'); pg.wait_for_timeout(3000)
    body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/booked.png')
    t('booking confirmed with an assigned worker', 'Imran' in body, body[:600].replace('\n', ' | '))
    english_only(pg, 'after booking')
    # Go to the booking itself
    s_, jobs = call('GET', '/bookings/worker', token=w_elec)
    js = jobs.get('bookings') or jobs.get('jobs') or []
    t('worker received the job', len(js) == 1, jobs)
    bid = js[0]['id'] if js else None
    pg.goto(APP); pg.wait_for_timeout(2500)
    tap(pg, 'My Bookings'); pg.wait_for_timeout(2000)
    body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/mybookings.png')
    t('My Bookings lists the booking', 'Ceiling Fan Repair' in body, body[:400])
    english_only(pg, 'my bookings')
    tap(pg, 'Ceiling Fan Repair'); pg.wait_for_timeout(2000)
    # Worker accepts and sets off: the screen follows
    call('PUT', f'/bookings/{bid}/status', {'status': 'accepted'}, w_elec)
    call('PUT', f'/bookings/{bid}/status', {'status': 'on_the_way'}, w_elec)
    call('PUT', '/workers/location', {'latitude': HOME['latitude'] + 0.4 / 111.2, 'longitude': HOME['longitude']}, w_elec)
    pg.wait_for_timeout(12000)
    body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/on-the-way.png')
    t('booking screen updates by itself: worker on the way', 'way' in body.lower(), body[:600].replace('\n', ' | '))
    english_only(pg, 'booking detail (on the way)')
    # Chat
    chat = [l for l in pg.get_by_text(re.compile('chat|message', re.I)).all() if l.is_visible()]
    if chat:
        chat[-1].click(); pg.wait_for_timeout(1500)
        ins = visible_inputs(pg)
        ins[-1].fill('Gate is green, house 12'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
        sendb = [l for l in pg.get_by_text(re.compile('^(Send|➤)$')).all() if l.is_visible()]
        if sendb: sendb[-1].click()
        pg.wait_for_timeout(1500)
        s_, m = call('GET', f'/bookings/{bid}/messages', token=w_elec)
        t('chat message reaches the worker', any('Gate is green' in (x.get('body') or '') for x in m.get('messages', [])), m)
        call('POST', f'/bookings/{bid}/messages', {'body': 'Coming in 5 minutes'}, w_elec)
        pg.wait_for_timeout(6000)
        t('worker reply shows in the chat', 'Coming in 5 minutes' in pg.inner_text('body'))
        english_only(pg, 'chat')
        pg.screenshot(path=f'{SHOTS}/chat.png')
        pg.go_back(); pg.wait_for_timeout(1500)
    else:
        t('chat button on booking screen', False, pg.inner_text('body')[:500])
    for st in ['arrived', 'in_progress', 'completed']:
        call('PUT', f'/bookings/{bid}/status', {'status': st}, w_elec)
    pg.wait_for_timeout(12000)
    body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/completed.png')
    t('booking screen shows the job completed', 'complete' in body.lower(), body[:600].replace('\n', ' | '))
    english_only(pg, 'completed booking')
    try:
        tap(pg, 'Rate your worker'); pg.wait_for_timeout(1500)
        english_only(pg, 'rate worker')
        stars = [l for l in pg.get_by_text('★', exact=True).all() if l.is_visible()]
        stars[4].click(); pg.wait_for_timeout(400)
        ins = visible_inputs(pg)
        if ins: ins[-1].fill('Quick and neat work')
        pg.screenshot(path=f'{SHOTS}/rate.png')
        sub = [l for l in pg.get_by_text(re.compile('submit', re.I)).all() if l.is_visible()]
        sub[-1].click(); pg.wait_for_timeout(2500)
        s_, rv = call('GET', '/workers/reviews', token=w_elec)
        st_ = rv.get('stats') or {}
        t('customer rated the worker 5 stars from the app', str(st_.get('total_ratings')) == '1' and str(st_.get('five_star')) == '1', st_)
    except Exception as e:
        t('rating screen works', False, repr(e) + ' ' + pg.inner_text('body')[:400])
    # --- custom job ---
    pg.goto(APP); pg.wait_for_timeout(2500)
    tap(pg, 'Plumber', exact=True); pg.wait_for_timeout(1500)
    cj = [l for l in pg.get_by_text(re.compile('not (on the|in the|listed)', re.I)).all() if l.is_visible()]
    if cj:
        cj[-1].click(); pg.wait_for_timeout(2000)
        body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/custom.png')
        english_only(pg, 'custom job form')
        ins = visible_inputs(pg)
        desc = [i for i in ins if i.evaluate('e => e.tagName') == 'TEXTAREA'] or ins
        desc[0].fill('Water pressure is very low on the upper floor, maybe the pump')
        bud = [i for i in ins if 'budget' in (i.get_attribute('placeholder') or '').lower() or (i.get_attribute('inputmode') or '') in ('numeric', 'decimal') or (i.get_attribute('type') or '') == 'number']
        if bud: bud[0].fill('1500')
        addr = [i for i in visible_inputs(pg) if 'address' in (i.get_attribute('placeholder') or '').lower()]
        if addr: addr[0].fill('House 12, Street 4, Saddar')
        tap(pg, 'Get offers from workers'); pg.wait_for_timeout(3000)
        body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/custom-posted.png')
        s_, oj = call('GET', '/bookings/open-jobs', token=w_plum)
        jobs2 = oj.get('jobs') or []
        t('custom job posted and nearby plumber sees it', len(jobs2) == 1, [body[:300], oj])
        if jobs2:
            cid = jobs2[0]['id']
            call('POST', f'/bookings/{cid}/offers', {'price': 1700, 'note': 'Can come in 30 minutes'}, w_plum)
            # The app's "See offers" pop-up button does not show in the browser build: open it from My Bookings.
            pg.goto(APP); pg.wait_for_timeout(2500); tap(pg, 'My Bookings'); pg.wait_for_timeout(2000)
            mine = [l for l in pg.get_by_text(re.compile('Water pressure|Custom job', re.I)).all() if l.is_visible()]
            mine[0].click()
            pg.wait_for_timeout(4000)
            body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/offer.png')
            t('offer appears for the customer', '1,700' in body or '1700' in body, body[:600].replace('\n', ' | '))
            english_only(pg, 'offers')
            acc = [l for l in pg.get_by_text(re.compile('^(Choose|Accept)', re.I)).all() if l.is_visible()]
            if acc:
                acc[0].click(); pg.wait_for_timeout(1500)
                conf = [l for l in pg.get_by_text(re.compile('^(Yes|Accept|OK|Confirm)', re.I)).all() if l.is_visible()]
                if conf: conf[-1].click()
                pg.wait_for_timeout(3000)
                s_, d = call('GET', f'/bookings/{cid}', token=w_plum)
                bk = d.get('booking') or d
                t('customer accepted the offer: job goes to the plumber at 1,700', str(bk.get('status')) in ('pending', 'accepted') and float(bk.get('amount') or 0) == 1700, bk)
            else:
                t('Choose button on offer', False, body[:500])
    else:
        t('"not listed" custom job card on category page', False, pg.inner_text('body')[:600])
    # --- account ---
    pg.goto(APP); pg.wait_for_timeout(2500)
    acc = [l for l in pg.get_by_text(re.compile('^(AR|Account|👤)', re.I)).all() if l.is_visible()]
    pg.goto(APP + 'Account') if not acc else acc[0].click()
    pg.wait_for_timeout(2000)
    body = pg.inner_text('body'); pg.screenshot(path=f'{SHOTS}/account.png')
    t('account: no language section, delete account available', 'Language' not in body and 'Zubaan' not in body and 'Delete' in body, body[:600].replace('\n', ' | '))
    english_only(pg, 'account')


if __name__ == '__main__':
    main()
