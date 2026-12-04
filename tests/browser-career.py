from playwright.sync_api import sync_playwright, expect
from browser_support import OUT, launch, open_page, preview, screen


def create_club(page, url, suffix):
    page.goto(url)
    screen(page, 'name', '#club-input')
    page.locator('#club-input').fill(f'Career Test {suffix}')
    page.locator('#continue').click()
    screen(page, 'badge', '#badge-preview')
    page.locator('#continue').click()
    screen(page, 'username', '#username-input')
    page.locator('#username-input').fill(f'career_{suffix}')
    page.locator('#continue').click()
    screen(page, 'friends', '#friend-query')
    page.locator('#continue').click()
    screen(page, 'home', '#home-profile')


def career_api(page, url):
    data = page.evaluate('''async () => {
      const response = await fetch('/api/career', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:'{"action":"sync"}'
      });
      return await response.json();
    }''')
    assert 'error' not in data, data.get('error')
    return data


def career_flow(page, url, suffix):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    create_club(page, url, suffix)
    page.goto(url + 'career-preview.html')
    expect(page.locator('#club-name')).to_have_text(f'Career Test {suffix}')
    page.locator('#fixture-view').click()
    expect(page.locator('#match-focus #pitch')).to_be_visible()
    page.locator('[data-tactic=Attacking]').click()
    expect(page.locator('[data-tactic=Attacking]')).to_have_attribute('aria-pressed', 'true')
    page.locator('#press-toggle').click()
    expect(page.locator('#press-toggle')).to_have_attribute('aria-pressed', 'true')
    page.locator('#match-focus-stats').click()
    expect(page.locator('.match-stats')).to_be_visible()
    page.get_by_text('Lineups', exact=True).click()
    page.locator('[data-profile]').last.click()
    expect(page.locator('.player-hero')).to_be_visible()
    page.locator('#back').click()
    page.locator('#back').click()

    page.locator('[data-page=rewards]').click()
    page.locator('[data-claim=welcome]').click()
    expect(page.locator('.reward-balance strong')).to_have_text('10')
    page.locator('#reward-packs').click()
    for i in range(10, 0, -1):
        expect(page.locator('#open-pack')).to_have_text(f'Open free pack · {i} left')
        page.locator('#open-pack').click()
    expect(page.locator('#open-pack')).not_to_contain_text('free pack')
    expect(page.locator('.pack-reveal [data-profile]')).to_have_count(3)
    pack = page.locator('.pack-reveal [data-profile]').first
    portrait = pack.locator('.player-avatar').get_attribute('class')
    pack.click()
    expect(page.locator('.player-hero .player-avatar')).to_have_attribute('class', portrait)
    expect(page.locator('.attribute meter').first).to_be_visible()
    page.locator('#back').click()
    page.locator('#pack-odds summary').click()
    expect(page.locator('.pack-odds table')).to_be_visible()
    page.locator('#pack-squad').click()
    expect(page.locator('.formation-player')).to_have_count(11)
    page.locator('.formation-player').first.click()
    page.locator('#replace-player').click()
    expect(page.locator('#bench-slot')).to_be_visible()
    page.locator('#formation').select_option('4-2-3-1')
    page.locator('#auto-lineup').click()
    page.locator('#save-lineup').click()
    expect(page.locator('#save-lineup')).to_be_disabled()
    page.locator('#collection-link').click()
    expect(page.locator('#collection-count')).to_have_text('48 players')
    page.locator('#collection-rarity').select_option('diamond')
    expect(page.locator('#collection-rarity')).to_have_value('diamond')
    page.locator('#collection-search').fill('unmatched-name')
    expect(page.locator('#collection-count')).to_have_text('0 players')
    page.locator('#back').click()
    page.locator('#back').click()
    page.locator('#shop').click()
    expect(page.locator('[data-profile]')).to_have_count(11)
    page.locator('[data-profile]').first.click()
    expect(page.locator('.player-hero .player-tier')).to_have_text('Diamond')
    if suffix == 'mobile':
        page.screenshot(path=str(OUT / 'career-profile-mobile.png'))
    page.locator('#back').click()
    page.locator('#back').click()
    page.locator('[data-page=league]').click()
    expect(page.locator('.journey-panel progress')).to_be_visible()
    page.locator('#back').click()

    page.request.post(url + 'test/advance')
    page.reload()
    expect(page.locator('#last-result')).to_be_visible(timeout=20000)
    page.locator('[data-page=stats]').click()
    expect(page.locator('.stat-top').first).to_be_visible()
    page.locator('[data-profile]').first.click()
    expect(page.get_by_text('Career totals', exact=True)).to_be_visible()
    expect(page.locator('.player-hero')).to_be_visible()
    state = career_api(page, url)
    assert state['formation'] == '4-2-3-1'
    assert state['tactics']['press'] and state['tactics']['mode'] == 'Attacking'
    assert state['stats']['played'] >= 1 and len(state['inventory']) == 48
    assert page.evaluate('document.querySelector(".phone").scrollWidth <= innerWidth + 1')
    assert not errors, errors
    return state


with preview() as url, sync_playwright() as p:
    browser = launch(p)
    for suffix, width, height in [('small',320,568), ('mobile',390,844), ('desktop',1440,900)]:
        context, page = open_page(browser, width, height, suffix != 'desktop')
        state = career_flow(page, url, suffix)
        page.goto(url+'?club=1')
        screen(page,'home','#home-profile')
        page.locator('#home-profile').click()
        page.locator('#club-account').click()
        page.locator('#generate-code').click()
        expect(page.locator('#recovery-value')).to_be_visible()
        code = page.locator('#recovery-value').text_content()
        second, recovery = open_page(browser, width, height, suffix != 'desktop')
        recovery.goto(url)
        screen(recovery, 'name', '#restore-link')
        recovery.locator('#restore-link').click()
        recovery.locator('#recovery-input').fill(code)
        recovery.locator('#continue').click()
        screen(recovery,'home','#home-profile')
        restored = career_api(recovery,url)
        assert restored['account']['id'] == state['account']['id']
        assert restored['lineup'] == state['lineup'] and restored['tactics'] == state['tactics']
        assert restored['gold'] >= state['gold'] and len(restored['inventory']) == 48
        second.close()
        context.close()
        print(f'{suffix}: career and second-device restore passed')
    browser.close()
