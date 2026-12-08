from time import monotonic
from playwright.sync_api import sync_playwright, expect
from browser_support import OUT, assert_phone_frame, assert_type, launch, open_page, preview, screen


def create_club(page, url, suffix):
    started = monotonic()
    page.goto(url)
    screen(page, 'name', '#club-input')
    expect(page.locator('#continue span')).to_have_css('color', 'rgb(0, 0, 0)')
    page.locator('#club-input').fill('Career Test ' + suffix.replace('_', ' '))
    page.locator('#continue').click()
    screen(page, 'badge', '#badge-preview')
    page.locator('#continue').click()
    screen(page, 'username', '#username-input')
    page.locator('#username-input').fill(f'career_{suffix}')
    page.locator('#password-input').fill('career-pass')
    page.locator('#continue').click()
    screen(page, 'friends', '#friend-query')
    page.locator('#continue').click()
    screen(page, 'home', '#home-profile')
    return monotonic() - started


def game_api(page, path, action):
    data = page.evaluate('''async ([path, action]) => {
      const response = await fetch(path, {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(action)
      });
      return await response.json();
    }''', [path, action])
    assert 'error' not in data, data.get('error')
    return data


def career_api(page, url):
    return game_api(page, '/api/career', {'action': 'sync'})


def shared_edge_width(page):
    # Fractional CSS border widths are snapped to device pixels by browsers.
    return page.evaluate("""() => {const e=document.createElement('div');e.style.cssText='position:absolute;visibility:hidden;border:var(--edge-width) solid white';document.body.append(e);const width=getComputedStyle(e).borderTopWidth;e.remove();return width;}""")


def assert_home_fits(page):
    page.evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
    phone = page.locator('.phone')
    dimensions = phone.evaluate('el => [el.scrollHeight, el.clientHeight, el.scrollWidth, el.clientWidth]')
    assert dimensions[2] <= dimensions[3] + 1, dimensions
    # The home pitch is always full width at its true 124:81 shape; the page
    # scrolls on shorter screens instead of shrinking or squashing it.
    pitch, room = page.evaluate("""(() => { const c = document.getElementById('pitch');
      return [[c.clientWidth, c.clientHeight], c.closest('.fixture').clientWidth]; })()""")
    assert abs(pitch[0] / pitch[1] - 124 / 81) < 0.02, pitch
    assert abs(pitch[0] - room) <= 1, (pitch, room)
    dock_fit = page.evaluate("""() => {
      const dock = document.querySelector('.dock').getBoundingClientRect();
      const phone = document.querySelector('.phone').getBoundingClientRect();
      const v = window.visualViewport;
      return {bottom: dock.bottom, visible: (v?.offsetTop || 0) + (v?.height || innerHeight), mainBottom: phone.bottom, dockTop: dock.top};
    }""")
    assert abs(dock_fit['bottom'] - dock_fit['visible']) <= 2, dock_fit
    assert abs(dock_fit['mainBottom'] - dock_fit['dockTop']) <= 2, dock_fit
    # The only space under the tabs is the actual home-indicator inset plus the small inner padding.
    dock_gap = page.evaluate("""() => {const dock=document.querySelector('.dock'), tab=dock.querySelector('.dock-tab');return {gap:dock.getBoundingClientRect().bottom-tab.getBoundingClientRect().bottom,inset:parseFloat(getComputedStyle(dock).paddingBottom)};}""")
    assert dock_gap['gap'] <= dock_gap['inset'] + 5, dock_gap
    expect(page.locator('#friends-card')).to_have_css('border-top-width', '0px')
    expect(page.locator('#friends-card')).to_have_css('border-radius', '0px')
    frame = phone.bounding_box()
    for selector in ('#club-action', '#manage-action', '#claim-gold', '#fixture-view', '#tier-badge',
                     '#league-card', '#friends-card', '.dock-tab'):
        for control in page.locator(selector).all():
            if not control.is_visible():
                continue
            bounds = control.bounding_box()
            assert bounds['height'] >= 44, (selector, bounds)
            assert bounds['x'] >= frame['x'] - 1, (selector, bounds)
            assert bounds['x'] + bounds['width'] <= frame['x'] + frame['width'] + 1, (selector, bounds)


def assert_landscape_focus(page):
    """The full view is landscape: turned sideways on an upright phone, native otherwise."""
    page.evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
    info = page.evaluate("""(() => { const d = document.getElementById('match-focus'), c = document.getElementById('pitch');
      const r = c.getBoundingClientRect();
      return {cls: d.className, size: [c.clientWidth, c.clientHeight], box: [r.left, r.top, r.right, r.bottom],
              view: [innerWidth, innerHeight], coarse: matchMedia('(pointer: coarse)').matches,
              full: document.fullscreenElement === document.getElementById('match-focus-surface')}; })()""")
    upright = info['view'][1] > info['view'][0]
    # Real full screen cannot be turned with CSS; there the phone itself is turned.
    rotated = upright and info['coarse'] and not info['full']
    assert ('is-rotated' in info['cls']) == rotated, info
    assert ('is-landscape' in info['cls']) == (rotated or not upright), info
    width, height = info['size']
    assert abs(width / height - 124 / 81) < 0.02, info
    left, top, right, bottom = info['box']
    assert left >= -1 and top >= -1 and right <= info['view'][0] + 1 and bottom <= info['view'][1] + 1, info
    # Bigger than the home pitch: most of the screen's short side.
    assert height >= min(info['view']) * 0.55, info


def dismiss_guide(page, verify=False):
    guide = page.locator('#guide')
    expect(guide).to_be_visible(timeout=15000)
    if verify:
        expect(page.locator('#guide-title')).to_have_text('welcome to bitballerz.')
        expect(page.locator('#guide-steps li')).to_have_count(4)
        expect(page.locator('#guide-steps li.is-current')).to_contain_text('open 10 welcome packs')
        expect(page.locator('#guide-go')).to_have_text('open packs • 10 left')
        expect(page.locator('.dock-tab[data-tab=shop].coach')).to_have_count(1)
    page.locator('#guide-close').click()
    expect(guide).not_to_be_visible()


def career_flow(page, url, suffix):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    onset = create_club(page, url, suffix)
    page.goto(url + 'career-preview.html')
    expect(page.locator('#club-sub')).to_have_text(f'Career Test {suffix}')
    expect(page.locator('#match-locked')).to_be_visible()
    expect(page.locator('#match-locked-title')).to_have_text('you need players!')
    expect(page.locator('#match-locked')).to_have_css('background-color', 'rgb(142, 22, 36)')
    expect(page.locator('#tier-badge')).to_have_css('background-color', 'rgb(142, 22, 36)')
    expect(page.locator('#tier-badge')).to_have_text('1')
    expect(page.locator('#manager-level-number')).to_have_css('color', 'rgb(255, 255, 255)')
    initial = career_api(page, url)
    assert initial['active'] is None and initial['stats']['played'] == 0 and initial['inventory'] == []
    page.locator('#manage-action').click()
    expect(page.locator('.team-sheet .empty-slot')).to_have_count(11)
    expect(page.locator('.club-roster .empty-bench')).to_have_count(7)
    page.locator('#get-players').click()
    expect(page.locator('[data-shop-tab=rewards]')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#claim-pack-list #open-free-pack')).to_have_count(1)
    for i in range(10, 0, -1):
        page.locator('#open-free-pack').click()
        expect(page.locator('#pack-moment')).to_be_visible()
        expect(page.locator('#pack-moment-ok')).to_be_visible(timeout=12000)
        expect(page.locator('#pack-moment-ok')).to_have_text('continue')
        page.locator('#pack-moment-ok').click()
        expect(page.locator('#pack-moment')).to_be_hidden()
    page.locator('.dock-tab[data-tab=home]').click()
    page.locator('#manage-action').click()
    page.locator('#auto-lineup').click()
    expect(page.locator('#start-career')).to_be_enabled()
    assert career_api(page, url)['active'] is None
    page.locator('#start-career').click()
    expect(page.locator('#match-locked')).to_be_hidden()
    page.reload()
    expect(page.locator('#club-sub')).to_have_text(f'Career Test {suffix}')
    page.wait_for_timeout(800)
    assert not page.locator('#guide').is_visible(), 'guide should open once per club'
    assert_phone_frame(page)
    assert_home_fits(page)
    # Presentation-only test; real away statistics continue to come from the server.
    page.evaluate("document.getElementById('away-summary').showModal()")
    expect(page.locator('#away-summary')).to_be_visible()
    expect(page.locator('.currency-gold')).to_have_css('background-color', 'rgb(0, 138, 16)')
    expect(page.locator('.currency-gold')).to_have_css('width', '96px')
    expect(page.locator('.currency-gold')).to_have_css('height', '36px')
    expect(page.locator('.currency-gold .currency-icon')).to_have_css('width', '17px')
    expect(page.locator('#gold-amount')).to_have_css('font-size', '14px')
    expect(page.locator('#gold-amount')).to_have_css('color', 'rgb(255, 255, 255)')
    expect(page.locator('.currency-gold .gem-face')).to_have_css('fill', 'rgb(255, 255, 255)')
    expect(page.locator('#away-summary')).to_have_css('border-top-width', '0px')
    tiles = page.locator('.away-grid > div')
    expect(tiles).to_have_count(6)
    for tile in tiles.all():
        expected_fill = 'rgb(0, 138, 16)' if tile.locator('#away-gold').count() else 'rgb(27, 27, 27)'
        expect(tile).to_have_css('background-color', expected_fill)
        if tile.locator('#away-gold').count():
            expect(tile.locator('strong')).to_have_css('color', 'rgb(255, 255, 255)')
            expect(tile.locator('span')).to_have_css('color', 'rgb(255, 255, 255)')
        expect(tile).to_have_css('border-top-width', '0px')
    boxes = [tile.bounding_box() for tile in tiles.all()]
    assert all(abs(box['width'] - boxes[0]['width']) <= 1 and abs(box['height'] - boxes[0]['height']) <= 1 for box in boxes)
    expect(page.locator('#away-title')).to_have_css('font-size', '18px')
    page.locator('#away-continue').focus()
    expect(page.locator('#away-continue')).to_have_css('outline-style', 'none')
    expect(page.locator('#away-continue')).to_have_css('border-top-width', shared_edge_width(page))
    page.locator('#away-continue').click()
    expect(page.locator('#away-summary')).to_be_hidden()
    assert page.locator('.dock').is_visible()
    assert page.locator('.dock-tab[data-tab=home][aria-current=true]').count() == 1
    expect(page.locator('#club-sub')).to_have_css('color', 'rgb(181, 181, 181)')
    for selector in ('#score', '#manage-action span:not(.action-icon)'):
        assert_type(page.locator(selector))
    assert page.locator('img[src*="guide.webp"], #character').count() == 0
    expect(page.locator('#minute')).to_have_css('font-weight', '500')
    expect(page.locator('#minute')).to_have_css('font-size', '13px')
    assert onset < 60
    print(f'{suffix}: local onboarding to club in {onset:.1f} seconds', flush=True)
    page.screenshot(path=str(OUT / f'career-{suffix}.png'))
    # Taps on the pitch only pick or clear a player; full screen opens only from its button.
    box = page.locator('#pitch').bounding_box()
    page.mouse.click(box['x'] + 6, box['y'] + box['height'] - 8)
    page.wait_for_timeout(200)
    assert not page.locator('#match-focus').is_visible()
    if suffix == 'desktop':
        page.locator('#match-fullscreen').click()
        expect(page.locator('#match-focus #pitch')).to_be_visible()
        assert_landscape_focus(page)
        page.locator('#match-focus-stats').click()
    else:
        expect(page.locator('#match-fullscreen')).to_be_hidden()
        assert not page.locator('#match-focus').is_visible()
        page.locator('#match-stats-open').click()
    # Live match page: score, possession and your XI with ovr, apps, goals, assists.
    expect(page.locator('#live-score')).to_be_visible()
    expect(page.locator('.live-table [data-live]')).to_have_count(11)
    page.locator('.live-table [data-live]').last.click()
    expect(page.locator('.player-hero')).to_be_visible()
    page.locator('#back').click()
    page.locator('#back').click()

    # Tapping the style pill on the pitch changes it in place; it does not open the full view.
    page.locator('#tactic-pill').click()
    expect(page.locator('#tactic-menu')).to_be_visible()
    assert not page.locator('#match-focus').is_visible()
    page.locator('#tactic-menu [data-tactic=Defensive]').click()
    expect(page.locator('#tactic-pill')).to_have_text('Defensive')
    expect(page.locator('#tactic-menu')).to_be_hidden()

    # Style and pressing live in manage game with formation and players. Every change saves at once.
    page.locator('#manage-action').click()
    page.locator('#content [data-tactic=Attacking]').click()
    expect(page.locator('#content [data-tactic=Attacking]')).to_have_attribute('aria-pressed', 'true')
    assert page.locator('#press-toggle').count() == 0
    assert page.locator('#tactics-page, #save-lineup').count() == 0
    page.locator('#back').click()
    expect(page.locator('#tactic-pill')).to_have_text('Attacking')

    # Paid items and rewards are separate sections of the shop.
    page.locator('.dock-tab[data-tab=shop]').click()
    assert page.locator('#shop-rewards, #reward-packs, #career-confirm').count() == 0
    offers = career_api(page, url)['packs']
    expect(page.locator('#shop-packs [data-pack]')).to_have_count(len(offers))
    expect(page.locator('[data-free-pack]')).to_have_count(0)
    expect(page.locator('[data-shop-disclosure=packs]')).to_have_count(0)
    expect(page.locator('#shop-packs [data-pack] .coin')).to_have_count(len(offers))
    expect(page.locator('#shop-packs .store-pack').first).to_have_css('background-color', 'rgb(0, 0, 0)')
    expect(page.locator('#shop-packs .store-pack').first).to_have_css('border-top-width', shared_edge_width(page))
    expect(page.locator('#shop-packs .store-pack-copy strong').first).to_have_css('color', 'rgb(255, 255, 255)')
    expect(page.locator('#shop-store .player-line').first).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
    expect(page.locator('#shop-store .player-line').first).to_have_css('border-top-width', '0px')
    expect(page.locator('#shop-store .player-line').first).to_have_css('border-bottom-width', '0px')
    expect(page.locator('#shop-store .player-entry .player-name').first).to_have_css('color', 'rgb(255, 255, 255)')
    expect(page.locator('#shop-packs [data-pack]').first).to_have_css('border-top-width', '0px')
    expect(page.locator('#market-section')).to_have_attribute('open', '')
    expect(page.locator('#shop-packs [data-art=squad]')).to_be_visible()
    expect(page.locator('#shop-packs [data-art=premier]')).to_be_visible()
    page.locator('#market-section summary').click()
    expect(page.locator('#market-section')).not_to_have_attribute('open', '')
    page.locator('[data-shop-tab=rewards]').click()
    page.locator('[data-shop-tab=shop]').click()
    expect(page.locator('#market-section')).not_to_have_attribute('open', '')
    page.locator('#market-section summary').click()
    expect(page.locator('#market-section')).to_have_attribute('open', '')
    expect(page.locator('#open-free-pack')).to_have_count(0)
    page.locator('[data-shop-tab=rewards]').click()
    expect(page.locator('#active-objectives article')).to_have_count(3)
    expect(page.locator('#claim-supply, #claim-daily, [data-claim=welcome]')).to_have_count(0)
    page.locator('[data-shop-tab=shop]').click()
    page.locator('.dock-tab[data-tab=shop]').click()
    assert 'rare or better' not in page.locator('#shop-packs').inner_text().lower()
    page.locator('.dock-tab[data-tab=home]').click()
    page.locator('#manage-action').click()
    page.locator('#auto-lineup').click()
    assert page.locator('#collection-link, .squad-tools, .last-match').count() == 0
    # Only the highest-rated non-starters are displayed under the pitch.
    snapshot = career_api(page, url)
    expected = sorted([p for p in snapshot['inventory'] if p['id'] not in snapshot['lineup']], key=lambda p: -p['ovr'])[:10]
    expect(page.locator('.club-roster .club-player')).to_have_count(len(expected))
    expect(page.locator('.club-roster .club-player').first).to_have_css('border-bottom-width', '0px')
    expect(page.locator('.team-sheet .formation-player').first).to_have_css('background-color', 'rgba(0, 0, 0, 0.9)')
    expect(page.locator('.team-sheet .tile-role').first).to_have_css('font-weight', '700')
    expect(page.locator('.team-sheet .player-name').first).to_have_css('color', 'rgb(255, 255, 255)')
    # One team sheet: tap a starter, then tap a substitute to bring them on.
    starters = page.locator('.team-sheet .formation-player')
    expect(starters).to_have_count(11)
    starters.first.click()
    expect(starters.first).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#sheet-bar')).to_contain_text('choose replacement')
    before_xi = career_api(page, url)['lineup']
    page.locator('.club-roster [data-bench]:not(.sheet-dim)').first.click()
    expect(page.locator('#manage-status')).to_have_text('saved')
    assert career_api(page, url)['lineup'] != before_xi
    assert page.locator('select#bench-slot, #bench-search').count() == 0
    starters.first.click()
    page.locator('#sheet-view').click()
    expect(page.locator('.player-hero')).to_be_visible()
    page.locator('#replace-player').click()
    expect(page.locator('.team-sheet .formation-player').first).to_have_attribute('aria-pressed', 'true')
    page.locator('#sheet-cancel').click()
    assert page.locator('#formation [data-formation]').count() == 32
    formation_button = page.locator('[data-formation]:enabled').last
    formation_name = formation_button.get_attribute('data-formation')
    formation_button.click()
    expect(page.locator('[data-formation="'+formation_name+'"]')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('.team-sheet')).to_have_attribute('data-formation-shape', formation_name)
    expect(page.locator('.team-sheet .formation-player')).to_have_count(11)
    expect(page.locator('#manage-status')).to_have_text('saved')
    assert career_api(page, url)['formation'] == formation_name
    page.locator('#auto-lineup').click()
    expect(page.locator('#manage-status')).to_have_text('saved')
    expect(page.locator('#sheet-bar')).to_contain_text('best xi')
    best_shape = career_api(page, url)['formation']
    page.locator('#back').click()
    page.locator('.dock-tab[data-tab=shop]').click()
    expect(page.locator('#market-section')).to_have_attribute('open', '')
    expect(page.locator('#shop-store [data-profile]')).to_have_count(len(career_api(page, url)['shop']['players']))
    assert page.locator('.phone').evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    page.screenshot(path=str(OUT / f'shop-{suffix}.png'))
    page.locator('#shop-store [data-profile]').first.click()
    expect(page.locator('.player-hero .player-tier')).to_have_text('Diamond')
    if suffix == 'mobile':
        page.screenshot(path=str(OUT / 'career-profile-mobile.png'))
    page.locator('#back').click()
    # Shop is a dock tab, so it has no back button: the dock goes home.
    expect(page.locator('#back')).to_be_hidden()
    page.locator('.dock-tab[data-tab=home]').click()
    expect(page.locator('#manager-level-number')).to_have_text(str(career_api(page, url)['level']['level']))
    expect(page.locator('#elo')).to_have_count(0)
    page.locator('#tier-badge').click()
    expect(page.locator('#league-overview')).to_be_visible()
    expect(page.locator('#league-overview .league-result')).to_have_count(5)
    expect(page.locator('#league-modal-table .table-row.is-you')).to_have_count(1)
    expect(page.locator('#league-modal-table .table-head [role=columnheader]')).to_have_count(8)
    assert page.locator('#league-modal-table').evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    expect(page.locator('#league-overview-close')).to_be_visible()
    expect(page.locator('#league-overview .league-pyramid-tier.current')).to_have_count(1)
    page.locator('#league-overview-close').click()
    expect(page.locator('#league-overview')).to_be_hidden()
    league = page.locator('#league-card')
    friends = page.locator('#friends-header')
    for row in (league, friends):
        expect(row).to_have_css('height', '60px')
        bounds = row.bounding_box()
        for selector in ('.section-title', '.chevron'):
            child = row.locator(selector).bounding_box()
            assert abs(child['y'] + child['height']/2 - bounds['y'] - bounds['height']/2) <= 1
    assert abs(league.bounding_box()['width'] - friends.bounding_box()['width']) <= 1
    group = page.locator('#home-links').bounding_box()
    league_box, friends_box = league.bounding_box(), friends.bounding_box()
    assert abs(friends_box['y'] - league_box['y'] - league_box['height']) <= 0.5
    assert abs(group['height'] - league_box['height'] - friends_box['height'] - float(shared_edge_width(page).removesuffix('px'))) <= 0.5
    for row in (league, friends):
        expect(row).to_have_css('border-top-width', '0px')
        expect(row).to_have_css('border-bottom-width', shared_edge_width(page))
    assert abs(league.locator('.section-title').bounding_box()['x'] - friends.locator('.section-title').bounding_box()['x']) <= 1
    assert abs(league.locator('.chevron').bounding_box()['x'] - friends.locator('.chevron').bounding_box()['x']) <= 1
    page.locator('#league-card').click()
    expect(page.locator('#league-panel')).to_be_visible()
    expect(page.locator('#home')).to_be_visible()
    expect(page.locator('#detail')).to_be_hidden()
    expect(page.locator('#league-table .table-row.is-you')).to_be_visible()
    page.locator('#league-promotion summary').click()
    expect(page.locator('#league-progress-detail progress').first).to_be_visible()
    assert page.locator('.phone').evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    page.screenshot(path=str(OUT / f'league-{suffix}.png'))
    page.locator('#league-card').click()
    expect(page.locator('#league-panel')).to_be_hidden()

    page.request.post(url + 'test/advance')
    page.reload()
    expect(page.locator('#claim-gold')).to_be_visible(timeout=20000)
    assert_home_fits(page)
    expect(page.locator('#claim-gold')).to_be_enabled(timeout=20000)
    before = career_api(page, url)
    assert before['claimableGold'] > 0
    selectors = ['#club-action', '#manage-action', '#claim-gold']
    initial = {selector: page.locator(selector).bounding_box() for selector in selectors}
    page.locator('#claim-gold').click()
    expect(page.locator('#pending-gold')).to_have_text('0')
    for selector in selectors:
        current = page.locator(selector).bounding_box()
        assert all(abs(current[k]-initial[selector][k]) <= 1 for k in ('x','y','width','height')), (selector, initial[selector], current)
    page.locator('.dock-tab[data-tab=home]').click()
    assert_home_fits(page)
    after = career_api(page, url)
    assert after['gold'] == before['gold'] + before['claimableGold']
    # Player career totals stay on each player card.
    page.locator('#manage-action').click()
    page.locator('.team-sheet .formation-player').first.click()
    page.locator('#sheet-view').click()
    expect(page.locator('.player-numbers')).to_contain_text('matches')
    expect(page.locator('.player-hero')).to_be_visible()
    state = career_api(page, url)
    assert state['formation'] == best_shape
    assert not state['tactics']['press'] and state['tactics']['mode'] == 'Attacking'
    assert state['stats']['played'] >= 1 and len(state['inventory']) == 48
    assert page.evaluate('document.querySelector(".phone").scrollWidth <= innerWidth + 1')
    assert not errors, errors
    return state


def purchase_flow(page, url):
    assert page.evaluate("fetch('/test/fund-store',{method:'POST'}).then(response=>response.status)") == 204
    page.reload()
    expect(page.locator('#gold-amount')).to_have_text('100,000')
    opening = career_api(page, url)
    diamond = opening['shop']['players'][0]
    page.locator('.dock-tab[data-tab=shop]').click()
    if not page.locator('#market-section').evaluate('el => el.open'):
        page.locator('#market-section > summary').click()
    # Two taps on the price buy: the first only arms it.
    buy = page.locator(f"[data-buy='{diamond['id']}']")
    expect(buy).to_contain_text(f"{diamond['price']:,}")
    buy.click()
    expect(buy).to_have_text(f"buy · {diamond['price']:,}")
    assert career_api(page, url)['gold'] == 100000
    buy.click()
    # The store only offers players you do not own, so the bought card leaves the list.
    expect(page.locator(f"[data-buy='{diamond['id']}']")).to_have_count(0)
    bought = career_api(page, url)
    assert bought['gold'] == 100000 - diamond['price']
    assert any(player['id'] == diamond['id'] for player in bought['inventory'])
    league_pack = page.locator('#shop-packs [data-pack]').first
    league_pack.click()
    expect(league_pack).to_contain_text('buy ·')
    page.screenshot(path=str(OUT / 'pack-confirm-mobile.png'))
    league_pack.click()
    expect(page.locator('#pack-moment .pack-reveal [data-profile]')).to_have_count(3)
    expect(page.locator('#pack-moment-ok')).to_be_visible(timeout=12000)
    expect(page.locator('#pack-moment-ok')).to_have_text('continue')
    page.locator('#pack-moment-ok').click()
    expect(page.locator('#pack-moment')).to_be_hidden()
    after = career_api(page, url)
    assert after['gold'] == bought['gold'] - bought['packs'][0]['price']
    assert len(after['inventory']) == len(bought['inventory']) + 3


with preview() as url, sync_playwright() as p:
    browser = launch(p)
    for suffix, width, height in [('small',320,568), ('mobile',390,844), ('desktop',1440,900)]:
        context, page = open_page(browser, width, height, suffix != 'desktop')
        state = career_flow(page, url, suffix)
        # Profile tab: your club and the settings that matter. No menu page.
        page.locator('.dock-tab[data-tab=account]').click()
        expect(page.locator('.dock-tab[data-tab=account]')).to_contain_text('club')
        expect(page.locator('#content .account-identity h2')).to_have_text(f'Career Test {suffix}')
        assert page.locator('.settings-cog, #open-guide, #content [data-page=leaderboards]').count() == 0
        expect(page.locator('#open-player-stats')).to_be_visible()
        page.locator('#open-collection').click()
        expect(page.locator('#collection-list [data-profile]').first).to_be_visible()
        page.locator('#back').click()
        expect(page.locator('#settings-username')).to_have_value(f'career_{suffix}')
        assert page.locator('#content .account-links a').count() == 0
        # Dedicated visual creators, no native select controls.
        page.locator('#open-kit-creator').click()
        expect(page.locator('#appearance-editor[data-editor="kit-creator"]')).to_be_visible()
        assert 1 <= page.locator('[data-appearance-choice]').count() <= 6
        assert page.locator('#appearance-editor select').count() == 0
        expect(page.locator('#appearance-preview .player-kit')).to_have_count(2)
        initial_badge = game_api(page, '/api/club', {'action': 'session'})['account']['badge']
        def choose_visual(index):
            expect(page.locator('[data-appearance-choice]').first).to_be_enabled()
            choice = page.locator(f'[data-appearance-choice="{index}"]')
            for _ in range(4):
                if choice.count():
                    choice.click()
                    expect(choice).to_have_attribute('aria-pressed', 'true')
                    return
                page.locator('#appearance-next').click()
            raise AssertionError(f'Visual option {index} unavailable')
        choose_visual(8)
        if initial_badge['palette'] != 8:
            page.locator('#settings-save-appearance').click()
            expect(page.locator('#colour-status')).to_contain_text('saved.')
        assert game_api(page, '/api/club', {'action': 'session'})['account']['badge'] == {**initial_badge, 'palette': 8}
        page.locator('#back').click()
        page.locator('#open-badge-creator').click()
        expect(page.locator('#appearance-editor[data-editor="badge-creator"]')).to_be_visible()
        assert page.locator('#appearance-editor select').count() == 0
        choose_visual(2)
        page.locator('[data-appearance-tab="symbol"]').click()
        choose_visual(4)
        page.locator('[data-appearance-tab="pattern"]').click()
        choose_visual(1)
        if any(initial_badge[k] != v for k, v in {'shape': 2, 'symbol': 4, 'pattern': 1}.items()):
            page.locator('#settings-save-appearance').click()
            expect(page.locator('#colour-status')).to_contain_text('saved.')
        assert game_api(page, '/api/club', {'action': 'session'})['account']['badge'] == {'shape': 2, 'symbol': 4, 'palette': 8, 'pattern': 1}
        page.locator('#back').click()
        page.locator('.account-settings > summary').click()
        page.locator('#settings-club').fill(f'Career Renamed {suffix}')
        page.locator('#settings-save-club').click()
        expect(page.locator('#settings-message')).to_have_text('Saved.')
        expect(page.locator('[data-setting=club]')).to_be_visible()
        assert game_api(page, '/api/club', {'action': 'session'})['account']['club'] == f'Career Renamed {suffix}'
        page.locator('#settings-password').fill('new-career-pass')
        page.locator('#settings-save-password').click()
        expect(page.locator('#settings-message')).to_contain_text('Password saved')
        # The same club opens on a second device with username and password.
        second, recovery = open_page(browser, width, height, suffix != 'desktop')
        recovery.goto(url)
        screen(recovery, 'name', '#restore-link')
        recovery.locator('#restore-link').click()
        recovery.locator('#login-username').fill(f'career_{suffix}')
        recovery.locator('#login-password').fill('new-career-pass')
        recovery.locator('#continue').click()
        screen(recovery,'home','#home-profile')
        restored = career_api(recovery,url)
        assert restored['account']['id'] == state['account']['id']
        assert restored['lineup'] == state['lineup'] and restored['tactics'] == state['tactics']
        assert restored['gold'] >= state['gold'] and len(restored['inventory']) == 48
        # Log out from settings ends that device's session only.
        recovery.goto(url + 'career-preview.html')
        recovery.wait_for_timeout(1500)
        if recovery.locator('#guide').is_visible():
            recovery.locator('#guide-close').click()
        recovery.locator('.dock-tab[data-tab=account]').click()
        recovery.locator('.account-settings > summary').click()
        recovery.locator('#settings-logout').click()
        expect(recovery.locator('#settings-logout')).to_have_text('tap again to log out')
        recovery.locator('#settings-logout').click()
        screen(recovery, 'access', '#existing')
        assert career_api(page, url)['account']['id'] == state['account']['id']
        second.close()
        context.close()
        print(f'{suffix}: career and second-device restore passed')
    first, captain = open_page(browser,390,844,True)
    second, friend = open_page(browser,390,844,True)
    create_club(captain,url,'rank_a')
    create_club(friend,url,'rank_b')
    captain_id = game_api(captain,'/api/club',{'action':'session'})['account']['id']
    friend_id = game_api(friend,'/api/club',{'action':'session'})['account']['id']
    game_api(captain,'/api/club',{'action':'friend','op':'request','target':friend_id})
    game_api(friend,'/api/club',{'action':'friend','op':'accept','target':captain_id})
    friend.goto(url+'career-preview.html')
    dismiss_guide(friend)
    expect(friend.locator('#friend-rows')).to_contain_text('Career Test rank a')
    captain.goto(url+'career-preview.html')
    dismiss_guide(captain)
    expect(captain.locator('#friend-rows')).to_contain_text('Career Test rank b')
    assert_home_fits(captain)
    captain.locator('.section-head[data-page=leaderboards]').click()
    expect(captain.locator('#content .ranking-row')).to_have_count(2)
    expect(captain.locator('#content .ranking-row.is-you')).to_contain_text('@career_rank_a')
    captain.locator('[data-board=overall]').click()
    expect(captain.locator('#content .ranking-row')).to_have_count(5)
    assert captain.evaluate('''() => [...document.querySelectorAll('#content .ranking-row')]
      .map(row=>Number(row.lastElementChild.textContent.replaceAll(',','')))
      .every((value,index,values)=>index===0||value<=values[index-1])''')
    captain.locator(f'#content [data-club="{friend_id}"]').click()
    captain.locator('#challenge-club').click()
    expect(captain.locator('#content')).to_contain_text('waiting for acceptance')
    expect(friend.locator('#friend-match-banner')).to_contain_text('challenge from')
    friend.locator('#friend-match-banner').click()
    friend.locator('#friend-accept').click()
    expect(friend.locator('#friend-match-clock')).to_contain_text('kickoff in')
    expect(captain.locator('#friend-match-clock')).to_contain_text('kickoff in', timeout=18000)
    listing = game_api(captain, '/api/career', {'action': 'friend-matches'})
    room = listing['rooms'][0]
    assert room['phase'] == 'countdown'
    assert 90000 <= room['kickoffAt'] - listing['serverNow'] <= 120000
    assert room['endAt'] - room['kickoffAt'] == 180000
    captain.evaluate("fetch('/test/advance',{method:'POST'})")
    read_match = {'action': 'friend-match-read', 'matchId': room['id']}
    final = game_api(captain, '/api/career', read_match)['room']
    assert final['phase'] == 'finished' and len(final['score']) == 2
    assert game_api(friend, '/api/career', read_match)['room']['score'] == final['score']
    expect(captain.locator('.friend-final')).to_contain_text('full time', timeout=18000)
    captain.locator('#back').click()
    captain.locator('.section-head[data-page=leaderboards]').click()
    expect(captain.locator('[data-board=overall]')).to_be_visible()
    game_api(captain,'/api/club',{'action':'friend','op':'block','target':friend_id})
    captain.locator('[data-board=overall]').click()
    expect(captain.locator('#content .ranking-row')).to_have_count(4)
    expect(captain.locator('#content')).not_to_contain_text('@career_rank_b')
    purchase_flow(captain,url)
    first.close()
    second.close()
    print('Two signed-in accounts: standings and themed purchases passed')
    browser.close()
