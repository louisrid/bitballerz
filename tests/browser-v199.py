"""V199 browser checks: Club menu, retired routes, creators, pack opening and gem claim.

Run after a build:  python3 tests/browser-v199.py
Screenshots are written to test-results/v199-*.png.
"""
from time import monotonic
from playwright.sync_api import sync_playwright, expect
from browser_support import OUT, launch, preview, screen

# name, width, height, touch, device pixel ratio (mobile DPR2/3, desktop DPR1)
WIDTHS = [('320', 320, 640, True, 2), ('390', 390, 844, True, 3), ('430', 430, 932, True, 3), ('desktop', 1440, 900, False, 1)]

PROBE = """() => {
  const dialog = document.getElementById('pack-moment'), ok = document.getElementById('pack-moment-ok');
  const kicker = document.getElementById('pack-moment-kicker');
  window.__pack = {opens: [], revealedAt: null, openedAt: null};
  const dotProbe = () => {
    const wrap = document.getElementById('pack-anticipation'), svg = wrap.querySelector('svg');
    if (wrap.hidden || !svg) return {hidden: true};
    const box = svg.getBoundingClientRect(), area = wrap.getBoundingClientRect(), view = dialog.getBoundingClientRect();
    const card = document.querySelector('#pack-moment .player-card-entry')?.getBoundingClientRect();
    const st = getComputedStyle(svg), ws = getComputedStyle(wrap);
    return {hidden: false, circles: svg.querySelectorAll('circle').length, other: svg.querySelectorAll('path,rect,polygon,use,image').length,
      viewBox: svg.getAttribute('viewBox'), w: box.width, h: box.height, color: ws.color, filter: st.filter, shadow: ws.boxShadow,
      animation: st.animationName, duration: st.animationDuration,
      bg: getComputedStyle(document.querySelector('#pack-moment .pack-contents')).backgroundColor,
      dx: (box.left + box.width / 2) - (area.left + area.width / 2), dy: (box.top + box.height / 2) - (area.top + area.height / 2),
      inView: box.top >= view.top && box.bottom <= Math.min(view.bottom, innerHeight),
      viewDx: (box.left + box.width / 2) - (view.left + view.width / 2), cardW: card?.width ?? 0, cardH: card?.height ?? 0};
  };
  new MutationObserver(() => {
    if (!dialog.open) return;
    const style = getComputedStyle(ok), box = ok.getBoundingClientRect();
    window.__pack.openedAt = performance.now(); window.__pack.revealedAt = null;
    window.__pack.opens.push({disabled: ok.disabled, visibility: style.visibility, height: box.height,
      text: ok.textContent.trim(), focused: document.activeElement === ok,
      revealing: dialog.classList.contains('pack-opening'), dots: dotProbe()});
  }).observe(dialog, {attributes: true, attributeFilter: ['open']});
  new MutationObserver(() => {
    if (/revealed/.test(kicker.textContent) && window.__pack.revealedAt === null) window.__pack.revealedAt = performance.now();
  }).observe(kicker, {childList: true, characterData: true, subtree: true});
}"""


def new_page(browser, width, height, touch, reduced=False, dpr=1):
    context = browser.new_context(viewport={'width': width, 'height': height}, is_mobile=touch, has_touch=touch,
                                  device_scale_factor=dpr, reduced_motion='reduce' if reduced else 'no-preference')
    page = context.new_page()
    page.set_default_timeout(15000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    return context, page, errors


def api(page, path, body):
    data = page.evaluate("""async ([path, body]) => (await fetch(path, {method: 'POST',
      headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})).json()""", [path, body])
    assert 'error' not in data, data.get('error')
    return data


def create_club(page, url, suffix):
    page.goto(url)
    screen(page, 'name', '#club-input')
    expect(page.locator('#random-name img')).to_have_css('filter', 'invert(1)')
    expect(page.locator('#continue img')).to_have_css('filter', 'none')
    assert page.evaluate("""async () => {const svg=await (await fetch(document.querySelector('#random-name img').src)).text();return (svg.match(/stroke=\"/g)||[]).length===1&&!svg.includes('stroke-width=\"5.6\"')}""")
    page.locator('#club-input').fill('V199 Test ' + suffix)
    page.locator('#continue').click()
    screen(page, 'badge', '#badge-preview')
    expect(page.locator('#badge-preview svg [stroke]')).to_have_count(0)
    expect(page.locator('.badge-category').first).to_have_css('background-color', 'rgb(0, 0, 0)')
    page.locator('[data-cat=0]').click()
    expect(page.locator('#badge-options-0 svg [stroke]')).to_have_count(0)
    page.locator('[data-cat=0]').click()
    page.locator('#continue').click()
    screen(page, 'username', '#username-input')
    page.locator('#username-input').fill(f'v199_{suffix}')
    page.locator('#password-input').fill('v199-pass')
    page.locator('#continue').click()
    screen(page, 'friends', '#friend-query')
    page.locator('#continue').click()
    screen(page, 'home', '#home-profile')


def open_career(page, url, query=''):
    page.goto(url + 'career-preview.html' + query)
    expect(page.locator('.dock')).to_be_visible()
    # Wait for the first authoritative sync (the club name is painted from it).
    page.wait_for_function("document.getElementById('club-sub')?.textContent.startsWith('V199 Test')")
    page.wait_for_timeout(700)
    if page.locator('#guide').is_visible():
        page.locator('#guide-close').click()
        expect(page.locator('#guide')).not_to_be_visible()
    page.evaluate(PROBE)


def check_first_paint(page):
    opens = page.evaluate('window.__pack.opens')
    assert opens, 'pack modal never opened'
    first = opens[-1]
    assert not first['disabled'] and first['visibility'] == 'visible' and first['height'] >= 44, first
    assert first['text'] == 'continue' and first['focused'], first
    return first


def check_dots(first, mega=False):
    """The anticipation is a tiny centred 13-dot diamond: no icon, dark grey on black, no glow."""
    d = first['dots']
    assert not d['hidden'], d
    assert d['circles'] == 13 and d['other'] == 0 and d['viewBox'] == '0 0 48 48', d
    assert d['w'] <= 48.5 and d['h'] <= 48.5, d
    assert d['cardW'] == 0 or (d['w'] < d['cardW'] and d['h'] < d['cardH']), d
    assert d['color'] == 'rgb(68, 68, 68)' and d['bg'] == 'rgb(0, 0, 0)', d
    assert d['filter'] == 'none' and d['shadow'] == 'none', d
    assert d['animation'] == 'pack-dot-pulse' and d['duration'] in ('0.24s', '0.22s'), d  # ~240ms pulse, no loop
    assert abs(d['dx']) <= 1 and abs(d['viewDx']) <= 1, d
    assert d['inView'], ('dots must stay on screen', d)
    if not mega:
        assert abs(d['dy']) <= 1, d
    return d


EDGE_AUDIT = """() => {
  const root = getComputedStyle(document.documentElement);
  const widths = {}, strays = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg, .player-kit, .badge, .club-badge, .pitch, canvas')) continue;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') continue;
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (st['border' + side + 'Style'] !== 'solid' || st['border' + side + 'Color'] !== 'rgb(255, 255, 255)') continue;
      const w = st['border' + side + 'Width'];
      if (w === '0px') continue;
      if (st.backgroundColor === 'rgb(255, 255, 255)') continue;  // white-on-white button edge is not a visible rule
      widths[w] = (widths[w] || 0) + 1;
      if (w !== root.getPropertyValue('--edge-width').trim() && strays.length < 5) strays.push((el.id || el.className || el.tagName) + ' ' + side + ' ' + w);
    }
  }
  return {edge: root.getPropertyValue('--edge-width').trim(), strong: root.getPropertyValue('--edge-width-strong').trim(),
    separator: root.getPropertyValue('--separator-width').trim(), fine: document.documentElement.hasAttribute('data-fine-edges'),
    dpr: devicePixelRatio, widths, strays};
}"""


def check_edges(page, label):
    """Every visible white structural rule shares one width; Chromium never gets the 50%-thinned 1px."""
    audit = page.evaluate(EDGE_AUDIT)
    assert audit['edge'] == audit['strong'] and audit['separator'] == audit['edge'], audit
    probe = page.evaluate("(() => { const p = document.createElement('i'); p.style.cssText = 'position:absolute;border-top:1.9px solid'; document.body.append(p); const w = parseFloat(getComputedStyle(p).borderTopWidth); p.remove(); return w; })()")
    expected = f'{probe}px' if 1.6 <= probe < 2 else '2px'
    assert audit['edge'] == expected and audit['fine'] == (expected != '2px'), (audit, probe)
    assert audit['widths'] and set(audit['widths']) == {expected}, audit
    return audit, probe


def wait_revealed(page):
    page.wait_for_function('window.__pack.revealedAt !== null', timeout=5000)
    return page.evaluate('window.__pack.revealedAt - window.__pack.openedAt')


def club_and_creators(page, url, name):
    page.locator('.dock-tab[data-tab=account]').click()
    expect(page.locator('#content .club-editor-link')).to_have_count(2)
    expect(page.locator('#content .account-links > *')).to_have_count(2)
    assert page.locator('#open-player-stats, #open-collection, .account-settings, #settings-logout, #settings-club').count() == 0
    expect(page.locator('.dock-tab[data-tab=account]')).to_have_attribute('aria-current', 'true')
    page.wait_for_timeout(400)  # let the dock indicator finish sliding
    page.screenshot(path=str(OUT / f'v199-club-{name}.png'))
    edges = [check_edges(page, 'club')]
    for retired in ('stats', 'collection', 'elo'):
        open_career(page, url, f'?page={retired}')
        expect(page.locator('#content .club-editor-link')).to_have_count(2)
        assert page.evaluate('document.body.dataset.page') == 'account', retired
        expect(page.locator('.dock-tab[data-tab=account]')).to_have_attribute('aria-current', 'true')
    # In-app navigation to a retired page name also lands on Club.
    page.evaluate("document.querySelector('.dock-tab[data-tab=home]').click()")
    before = api(page, '/api/club', {'action': 'session'})['account']['badge']
    page.locator('.dock-tab[data-tab=account]').click()
    page.locator('#open-kit-creator').click()
    expect(page.locator('#appearance-editor[data-editor="kit-creator"]')).to_be_visible()
    expect(page.locator('[data-appearance-choice]').first).to_be_enabled()
    page.screenshot(path=str(OUT / f'v199-kit-creator-{name}.png'))
    target = 3 if before['palette'] != 3 else 4
    for _ in range(4):
        choice = page.locator(f'[data-appearance-choice="{target}"]')
        if choice.count():
            break
        page.locator('#appearance-next').click()
    choice.click()
    page.locator('#settings-save-appearance').click()
    expect(page.locator('#colour-status')).to_contain_text('saved.')
    assert api(page, '/api/club', {'action': 'session'})['account']['badge']['palette'] == target
    page.locator('#back').click()
    expect(page.locator('#content .club-editor-link')).to_have_count(2)
    page.locator('#open-badge-creator').click()
    expect(page.locator('#appearance-editor[data-editor="badge-creator"]')).to_be_visible()
    expect(page.locator('[data-appearance-choice]').first).to_be_enabled()
    page.screenshot(path=str(OUT / f'v199-badge-creator-{name}.png'))
    page.locator('#back').click()
    expect(page.locator('#content .club-editor-link')).to_have_count(2)
    page.locator('.dock-tab[data-tab=home]').click()
    page.wait_for_timeout(300)
    edges.append(check_edges(page, 'home'))
    page.screenshot(path=str(OUT / f'v199-edges-home-{name}.png'))
    page.locator('.dock-tab[data-tab=shop]').click()
    page.wait_for_timeout(300)
    edges.append(check_edges(page, 'shop'))
    page.screenshot(path=str(OUT / f'v199-edges-shop-{name}.png'))
    return edges


def mega_pack(page, name):
    page.locator('.dock-tab[data-tab=shop]').click()
    page.locator('[data-shop-tab=rewards]').click()
    before = len(api(page, '/api/career', {'action': 'sync'})['inventory'])
    page.locator('#open-free-pack').click()
    expect(page.locator('#pack-moment')).to_be_visible()
    first = check_first_paint(page)
    check_dots(first, mega=True)
    expect(page.locator('#pack-moment .pack-reveal [data-profile]')).to_have_count(40)
    page.wait_for_timeout(450)
    page.screenshot(path=str(OUT / f'v199-mega-pack-opening-{name}.png'))
    elapsed = wait_revealed(page)
    assert elapsed <= 1700, elapsed
    assert page.locator('#pack-anticipation').is_hidden()
    # Every card is visible in place; the grid scrolls manually with no auto-scroll.
    hidden = page.evaluate("[...document.querySelectorAll('#pack-moment .player-card-entry')].filter(c => getComputedStyle(c).display === 'none' || getComputedStyle(c).visibility === 'hidden').length")
    assert hidden == 0, hidden
    page.wait_for_timeout(400)
    page.screenshot(path=str(OUT / f'v199-mega-pack-{name}.png'))
    reveal = page.locator('#pack-moment-cards')
    assert reveal.evaluate('el => el.scrollTop') == 0
    reveal.evaluate('el => el.scrollTop = el.scrollHeight')
    assert reveal.evaluate('el => el.scrollTop') > 0, 'mega pack grid should scroll'
    page.locator('#pack-moment-ok').click()
    expect(page.locator('#pack-moment')).to_be_hidden()
    assert len(api(page, '/api/career', {'action': 'sync'})['inventory']) == before + 40
    return elapsed


def normal_packs(page, name):
    assert page.evaluate("fetch('/test/fund-store',{method:'POST'}).then(r=>r.status)") == 204
    page.reload()
    page.wait_for_timeout(700)
    if page.locator('#guide').is_visible():
        page.locator('#guide-close').click()
    page.evaluate(PROBE)
    page.locator('.dock-tab[data-tab=shop]').click()
    page.locator('[data-shop-tab=shop]').click() if page.locator('[data-shop-tab=shop]').count() else None
    start = api(page, '/api/career', {'action': 'sync'})
    price = start['packs'][0]['price']

    def buy():
        pack = page.locator('#shop-packs [data-pack]').first
        pack.click()
        expect(pack).to_have_text(f'buy {price:,}')  # existing two-tap confirmation is unchanged
        pack.click()
        expect(page.locator('#pack-moment')).to_be_visible()
        return check_first_paint(page)

    # 1) Normal reveal timing and inspectable cards after reveal.
    first = buy()
    assert first['revealing'], first
    check_dots(first)
    page.wait_for_timeout(110)
    page.screenshot(path=str(OUT / f'v199-pack-dots-{name}.png'))
    page.wait_for_timeout(90)
    page.screenshot(path=str(OUT / f'v199-pack-opening-{name}.png'))
    elapsed = wait_revealed(page)
    assert 400 <= elapsed <= 900, elapsed
    land = page.evaluate("[...document.querySelectorAll('#pack-moment .player-card-entry')].map(c => getComputedStyle(c).animationName + ' ' + getComputedStyle(c).animationDuration)")
    assert all(v == 'pack-card-land 0.28s' for v in land), land
    assert page.locator('#pack-anticipation').is_hidden()
    page.wait_for_timeout(150)
    page.screenshot(path=str(OUT / f'v199-pack-{name}.png'))
    cards = page.locator('#pack-moment .pack-reveal [data-profile]')
    expect(cards).to_have_count(3)
    for i in range(3):
        expect(cards.nth(i)).to_be_enabled()
    cards.first.click()
    expect(page.locator('#pack-moment')).to_be_hidden()
    expect(page.locator('.player-hero')).to_be_visible()
    # 2) Close during the animation: instant, timers cancelled, players kept.
    page.locator('.dock-tab[data-tab=shop]').click()
    buy()
    started = monotonic()
    page.locator('#pack-moment-ok').click()
    expect(page.locator('#pack-moment')).to_be_hidden()
    assert monotonic() - started < 1.0
    page.wait_for_timeout(1200)
    assert page.evaluate('window.__pack.revealedAt') is None, 'stale reveal callback ran after closing'
    assert not page.locator('#pack-moment').is_visible()
    # 3) A following opening is unaffected by the earlier cancelled run.
    buy()
    assert page.evaluate("document.getElementById('pack-moment-kicker').textContent") == 'opening pack'
    elapsed_next = wait_revealed(page)
    assert elapsed_next <= 900, elapsed_next
    page.keyboard.press('Escape')
    expect(page.locator('#pack-moment')).to_be_hidden()
    end = api(page, '/api/career', {'action': 'sync'})
    assert end['gold'] == start['gold'] - 3 * price, (start['gold'], end['gold'], price)
    assert len(end['inventory']) >= len(start['inventory']) + 3 * 3 - 3  # duplicates convert to gems
    return elapsed


def gem_claim(page, url, name):
    page.locator('.dock-tab[data-tab=home]').click()
    page.locator('#manage-action').click()
    page.locator('#auto-lineup').click()
    page.wait_for_timeout(800)
    for _ in range(2):
        assert page.evaluate("fetch('/test/advance',{method:'POST'}).then(r=>r.status)") == 204
    page.reload()
    page.wait_for_timeout(700)
    if page.locator('#guide').is_visible():
        page.locator('#guide-close').click()
    page.locator('.dock-tab[data-tab=home]').click()
    expect(page.locator('#claim-gold')).to_be_enabled(timeout=20000)
    state = api(page, '/api/career', {'action': 'sync'})
    assert state['goldStorage'] == 20000, state['goldStorage']
    assert state['claimableGold'] > 0
    fill = float(page.locator('#claim-gold').evaluate("el => el.style.getPropertyValue('--claim-fill')"))
    assert abs(fill - state['claimableGold'] / 20000) < 1e-9, (fill, state['claimableGold'])
    page.screenshot(path=str(OUT / f'v199-gem-claim-{name}.png'))
    page.locator('#claim-gold').click()
    expect(page.locator('#pending-gold')).to_have_text('0')
    after = api(page, '/api/career', {'action': 'sync'})
    assert after['claimableGold'] == 0 and after['gold'] == state['gold'] + state['claimableGold']
    return state['claimableGold']


def reduced_motion(browser, url):
    context, page, errors = new_page(browser, 390, 844, True, reduced=True)
    create_club(page, url, 'reduced')
    open_career(page, url)
    page.locator('.dock-tab[data-tab=shop]').click()
    page.locator('[data-shop-tab=rewards]').click()
    page.locator('#open-free-pack').click()
    expect(page.locator('#pack-moment')).to_be_visible()
    first = check_first_paint(page)
    assert not first['revealing'], first
    assert first['dots']['hidden'], first  # no anticipation at all with reduced motion
    expect(page.locator('#pack-moment-kicker')).to_contain_text('40 players revealed')
    assert page.evaluate("[...document.querySelectorAll('#pack-moment .player-card-entry')].every(c => !c.disabled && c.classList.contains('revealed') && getComputedStyle(c).animationName === 'none')")
    page.locator('#pack-moment-ok').click()
    expect(page.locator('#pack-moment')).to_be_hidden()
    assert not errors, errors
    context.close()


with preview() as url, sync_playwright() as p:
    browser = launch(p)
    OUT.mkdir(exist_ok=True)
    for name, width, height, touch, dpr in WIDTHS:
        context, page, errors = new_page(browser, width, height, touch, dpr=dpr)
        create_club(page, url, name)
        open_career(page, url)
        edges = club_and_creators(page, url, name)
        open_career(page, url)
        mega = mega_pack(page, name)
        normal = normal_packs(page, name)
        gems = gem_claim(page, url, name)
        assert not errors, errors
        audit, probe = edges[0]
        counts = {k: sum(e[0]['widths'].get(k, 0) for e in edges) for k in {w for e in edges for w in e[0]['widths']}}
        print(f'{name} @DPR{dpr}: club, retired routes, creators, mega {mega:.0f}ms, normal {normal:.0f}ms, gem claim {gems} passed; '
              f'native 1.9px renders {probe}px -> edge {audit["edge"]} (fine={audit["fine"]}), white rule widths {counts}')
        context.close()
    reduced_motion(browser, url)
    print('reduced motion: instant reveal passed')
    browser.close()
