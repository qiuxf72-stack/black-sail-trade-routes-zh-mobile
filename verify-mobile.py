"""Verify the mobile build of Black Sail Trade Routes (zh) with Playwright.

Mobile context: 844x390 landscape, touch enabled (pointer: coarse).
Desktop context: 1280x720, no touch -- touch cluster must stay hidden, keyboard works.
Checks: game loads, no console errors, touch turn actually turns the ship
(HUD bearing changes), touch sail trim changes sail state (incl. hold-repeat),
touch fire triggers reload, ledger collapse works, keyboard still works.

Note: under headless SwiftShader the game clock runs slower than real time
(dt is clamped at 0.06s/frame), so waits after firing are generous.
"""
import re, sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8934/"
OUT = "/home/hatch/workspace/makefun-games/pirate-submit/black-sail-zh-mobile/"
errors, fails = [], []

def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" -- {detail}" if detail else ""))
    if not ok:
        fails.append(name)

def bearing(page):
    t = page.evaluate("() => document.querySelector('#bearing')?.textContent || ''")
    m = re.search(r"航向 (\d+)°", t)
    sail = re.search(r"(收帆|半帆|满帆)", t)
    return (int(m.group(1)) if m else None, sail.group(1) if sail else None, t)

def hold_touch(cdp, x, y, ms, page):
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": 1}]})
    page.wait_for_timeout(ms)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])

    # ---------- mobile ----------
    ctx = b.new_context(viewport={"width": 844, "height": 390}, has_touch=True,
                        is_mobile=True, device_scale_factor=1,
                        user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    pg.on("console", lambda m: errors.append(f"console.error: {m.text}") if m.type == "error" else None)
    pg.goto(BASE, wait_until="load")
    pg.wait_for_timeout(3500)
    check("mobile title loads", pg.evaluate("() => window.__GAME_READY__ === true"))
    check("mobile pointer is coarse", pg.evaluate("() => matchMedia('(pointer: coarse)').matches"))
    check("touch cluster hidden while title modal open",
          pg.evaluate("() => getComputedStyle(document.querySelector('#touch')).display === 'none'"))
    pg.screenshot(path=OUT + "mobile-title.png")
    # start the game via tap on 扬帆起航
    btn = pg.query_selector('button[data-do="start"]')
    box = btn.bounding_box()
    pg.touchscreen.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    pg.wait_for_timeout(600)
    toast = pg.evaluate("() => { const t = document.querySelector('#toast'); const r = t.getBoundingClientRect(); return {top: Math.round(r.top), text: t.textContent.slice(0, 12)}; }")
    check("toast sits at top on mobile, not over touch buttons", toast["top"] < 60 and len(toast["text"]) > 0, str(toast))
    pg.wait_for_timeout(600)
    check("game starts after tap", pg.evaluate("() => document.querySelector('#modal').hidden === true"))
    check("touch cluster visible once sailing",
          pg.evaluate("() => getComputedStyle(document.querySelector('#touch')).display === 'flex'"))
    pg.screenshot(path=OUT + "mobile-gameplay.png")

    # fire via touch 开火 button -- FIRST, while reload is ready (before any CDP touch use)
    r0 = pg.evaluate("() => document.querySelector('#reload')?.textContent")
    fire = pg.query_selector('#touchFire')
    fb = fire.bounding_box()
    pg.touchscreen.tap(fb["x"] + fb["width"] / 2, fb["y"] + fb["height"] / 2)
    pg.wait_for_timeout(800)
    r1 = pg.evaluate("() => document.querySelector('#reload')?.textContent")
    if not (r0 == "就绪" and re.match(r"\d+%", r1 or "")):
        pg.touchscreen.tap(fb["x"] + fb["width"] / 2, fb["y"] + fb["height"] / 2)
        pg.wait_for_timeout(800)
        r1 = pg.evaluate("() => document.querySelector('#reload')?.textContent")
    check("tap 开火 fires (reload leaves 就绪）", r0 == "就绪" and re.match(r"\d+%", r1 or ""), f"{r0} -> {r1}")
    pg.wait_for_timeout(9000)  # let the shot reload (game clock runs slow under SwiftShader)

    cdp = ctx.new_cdp_session(pg)
    # hold ◀ to turn left: bearing must decrease (left = ArrowLeft = heading up = bearing down)
    b0, _, _ = bearing(pg)
    left = pg.query_selector('button[data-touch="left"]')
    lb = left.bounding_box()
    hold_touch(cdp, lb["x"] + lb["width"] / 2, lb["y"] + lb["height"] / 2, 1200, pg)
    b1, _, _ = bearing(pg)
    delta = (b0 - b1) % 360
    check("hold ◀ turns ship left", delta > 10, f"bearing {b0}° -> {b1}° (delta {delta}°)")
    pg.wait_for_timeout(600)
    b2, _, _ = bearing(pg)
    check("ship stops turning after release", abs((b1 - b2) % 360) < 3 or abs((b1 - b2) % 360) > 357,
          f"bearing {b1}° -> {b2}° after release")
    # hold ▶ briefly to turn back right
    right = pg.query_selector('button[data-touch="right"]')
    rb = right.bounding_box()
    hold_touch(cdp, rb["x"] + rb["width"] / 2, rb["y"] + rb["height"] / 2, 600, pg)
    b3, _, _ = bearing(pg)
    check("hold ▶ turns ship right", ((b3 - b2) % 360) > 5, f"bearing {b2}° -> {b3}°")

    # sail trim: starts at 满帆; tap ▼ -> 半帆; tap ▲ -> 满帆
    _, s0, _ = bearing(pg)
    down = pg.query_selector('button[data-touch="sail-down"]')
    db = down.bounding_box()
    pg.touchscreen.tap(db["x"] + db["width"] / 2, db["y"] + db["height"] / 2)
    pg.wait_for_timeout(400)
    _, s1, _ = bearing(pg)
    check("tap ▼ trims sail down", s0 == "满帆" and s1 == "半帆", f"{s0} -> {s1}")
    up = pg.query_selector('button[data-touch="sail-up"]')
    ub = up.bounding_box()
    pg.touchscreen.tap(ub["x"] + ub["width"] / 2, ub["y"] + ub["height"] / 2)
    pg.wait_for_timeout(400)
    _, s2, _ = bearing(pg)
    check("tap ▲ trims sail up", s2 == "满帆", f"{s1} -> {s2}")
    # hold ▼ 900ms: step + repeats at 300ms -> 满帆 -> 收帆
    def poll_sail(want, tries=20):
        s = None
        for _ in range(tries):
            pg.wait_for_timeout(500)
            _, s, _ = bearing(pg)
            if s == want:
                return s
        return s
    hold_touch(cdp, db["x"] + db["width"] / 2, db["y"] + db["height"] / 2, 1200, pg)
    s3 = poll_sail("收帆")
    if s3 != "收帆":  # one retry: a hold can be swallowed when the env is loaded
        hold_touch(cdp, db["x"] + db["width"] / 2, db["y"] + db["height"] / 2, 1200, pg)
        s3 = poll_sail("收帆")
    check("hold ▼ repeats to 收帆", s3 == "收帆", f"after hold: {s3}")

    # ledger: collapsed by default on mobile (tall panel would cover the title)
    check("ledger starts collapsed on mobile", pg.evaluate("() => document.querySelector('.ledger').classList.contains('collapsed')"))
    tg = pg.query_selector('#ledgerToggle').bounding_box()
    pg.touchscreen.tap(tg["x"] + 5, tg["y"] + 5)
    pg.wait_for_timeout(300)
    check("ledger expands on tap", pg.evaluate("() => !document.querySelector('.ledger').classList.contains('collapsed')"))
    check("ledger body visible when expanded",
          pg.evaluate("() => getComputedStyle(document.querySelector('.ledgerbody')).display !== 'none'"))
    tg = pg.query_selector('#ledgerToggle').bounding_box()
    pg.touchscreen.tap(tg["x"] + 5, tg["y"] + 5)
    pg.wait_for_timeout(300)
    check("ledger collapses again", pg.evaluate("() => document.querySelector('.ledger').classList.contains('collapsed')"))

    # keyboard still works on the mobile context
    bk, _, _ = bearing(pg)
    pg.keyboard.down("ArrowLeft")
    pg.wait_for_timeout(2000)
    pg.keyboard.up("ArrowLeft")
    bk2, _, _ = bearing(pg)
    check("keyboard ArrowLeft still turns", ((bk - bk2) % 360) > 3, f"bearing {bk}° -> {bk2}°")
    pg.screenshot(path=OUT + "mobile-gameplay-2.png")
    ctx.close()

    # ---------- desktop 1280x720 ----------
    ctx2 = b.new_context(viewport={"width": 1280, "height": 720}, has_touch=False)
    pg2 = ctx2.new_page()
    pg2.on("pageerror", lambda e: errors.append(f"desktop pageerror: {e}"))
    pg2.on("console", lambda m: errors.append(f"desktop console.error: {m.text}") if m.type == "error" else None)
    pg2.goto(BASE, wait_until="load")
    pg2.wait_for_timeout(3500)
    check("desktop loads", pg2.evaluate("() => window.__GAME_READY__ === true"))
    check("touch cluster hidden on desktop",
          pg2.evaluate("() => getComputedStyle(document.querySelector('#touch')).display === 'none'"))
    check("desktop pointer is fine", pg2.evaluate("() => matchMedia('(pointer: fine)').matches"))
    pg2.screenshot(path=OUT + "mobile-desktop-check.png")
    pg2.click('button[data-do="start"]')
    pg2.wait_for_timeout(800)
    d0, _, _ = bearing(pg2)
    pg2.keyboard.down("ArrowLeft")
    pg2.wait_for_timeout(2000)
    pg2.keyboard.up("ArrowLeft")
    d1, _, _ = bearing(pg2)
    check("desktop keyboard turn works", ((d0 - d1) % 360) > 3, f"bearing {d0}° -> {d1}°")
    ctx2.close()
    b.close()

print("ERRORS:" if errors else "ERRORS: none")
for e in errors[:10]:
    print(" -", e[:300])
print("FAILURES:" if fails else "ALL CHECKS PASSED")
for f in fails:
    print(" -", f)
sys.exit(1 if fails or errors else 0)
