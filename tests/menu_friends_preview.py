from playwright.sync_api import sync_playwright, expect
from browser_support import OUT, assert_type, launch, open_page, preview, screen


def register(context, url, club, username):
    page = context.new_page()
    page.goto(url + 'gallery.html')

    def call(action, **params):
        return page.evaluate("""async (params) => {
          const response = await fetch('/api/club', {
            method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(params),
          });
          if (!response.ok) throw new Error(await response.text());
          return (await response.json()).account;
        }""", {'action': action, **params})

    account = call('create', nonce='test_nonce_' + username.ljust(45, '_'))
    patches = [
        {'club': club, 'abbreviation': 'LOU', 'badge': {'shape': 0, 'symbol': 0, 'palette': 0, 'pattern': 0}},
        {}, {'username': username}, {},
    ]
    for step, patch in enumerate(patches, start=1):
        account = call('save', rev=account['rev'], step=step, patch=patch)
    page.close()
    return account


with preview() as url, sync_playwright() as playwright:
    browser = launch(playwright)
    lou = browser.new_context()
    real = register(lou, url, 'Lou United', 'lou')
    context = browser.new_context()
    register(context, url, 'Valley Town', 'valley')
    state = context.storage_state()
    context.close()

    for width, height, touch in [(390, 844, True), (320, 568, True), (1440, 900, False), (1024, 440, False)]:
        context, page = open_page(browser, width, height, touch, storage_state=state)
        page.goto(url)
        screen(page, 'home', '#menu-toggle')
        toggle = page.locator('#menu-toggle')
        panel = page.locator('#game-menu')
        toggle.click()
        expect(toggle).to_have_attribute('aria-expanded', 'true')
        game, menu, button = (locator.bounding_box() for locator in (page.locator('#game'), panel, toggle))
        assert abs(menu['x'] - button['x']) < 1.1
        assert abs(menu['y'] - (button['y'] + button['height'] + 5)) < 1.1
        assert menu['x'] + menu['width'] <= game['x'] + game['width'] + 1
        expect(panel).to_have_css('background-color', 'rgb(255, 255, 255)')
        expect(panel.get_by_role('button')).to_have_count(2)
        assert_type(page.locator('#menu-refresh'))
        page.keyboard.press('ArrowDown')
        expect(page.locator('#menu-refresh')).to_be_focused()
        page.keyboard.press('ArrowDown')
        expect(page.locator('#menu-close')).to_be_focused()
        page.keyboard.press('Escape')
        expect(panel).to_have_count(0)
        expect(toggle).to_be_focused()
        toggle.click()
        page.screenshot(path=str(OUT / f'menu-{width}.png'))
        page.locator('#menu-close').click()
        expect(panel).to_have_count(0)
        toggle.click()
        page.mouse.click(game['x'] + game['width'] - 4, game['y'] + 5)
        expect(panel).to_have_count(0)
        context.close()

    context, page = open_page(browser, 390, 844, True, storage_state=state)
    page.goto(url)
    screen(page, 'home', '#home-friends')
    page.locator('#home-friends').click()
    card = page.locator('#search-results .player')
    expect(card).to_contain_text('@lou')
    expect(card).to_contain_text('Lou United')
    request = card.locator('[data-friend="request"]')
    expect(request).to_have_attribute('data-target', real['id'])
    request.click()
    expect(page.locator('#relationship-list .player')).to_contain_text('@lou')
    expect(card).to_have_count(0)
    browser.close()
print('Menu anchoring and keyboard controls at four sizes, genuine friend recommendation and request passed.', flush=True)
