#!/usr/bin/env python3
"""Build overview boards (HTML -> PNG) from shots/."""
import pathlib, asyncio
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
MOB = [("01-language","Language by sound","V-01"),("02-consent","Voice consent","V-02"),("03-home","Home · tap the mic","V-05"),
       ("04-listening","Listening","V-06"),("05-processing","Processing","V-07"),("06-confirm","Read-back confirm","V-08"),
       ("07-sent","Sent · request number","V-09"),("08-village-needs","Village needs · vote by voice","V-10"),("09-my-request","My request · status","V-11"),
       ("10-offline","Offline · saved on phone","V-12"),("11-mic-denied","Mic blocked · picture fallback","V-13")]
DESK = [("12-login","Panchayat sign-in","D-01"),("13-dashboard","Ranked needs · why ranked","D-02"),("14-group-detail","Need group detail","D-03"),
        ("15-meeting-mode","Gram Sabha meeting mode","D-05"),("16-post-update","Decision & spoken update","D-06"),("17-review-queue","Secretary review queue","D-07"),
        ("18-landing","Product landing page","Web"),("19-design-system","Design system · tokens & components","DS")]
CSS = """
@font-face{font-family:Poppins;src:url(../assets/fonts/Poppins-SemiBold.ttf);font-weight:600}
@font-face{font-family:Poppins;src:url(../assets/fonts/Poppins-Medium.ttf);font-weight:500}
@font-face{font-family:Inter;src:url(../assets/fonts/Inter.ttf);font-weight:100 900}
*{box-sizing:border-box}body{margin:0;background:#F3EBDD;font-family:Inter}
.b{padding:72px 80px 88px}
.h{display:flex;align-items:center;gap:24px;margin-bottom:56px}
.h img{height:88px}.h .sp{flex:1}
.h h1{margin:0;font:600 64px/1.1 Poppins;color:#1C2420;letter-spacing:-.02em;text-align:right}
.h p{margin:10px 0 0;font:500 26px/1.4 Inter;color:#525D57;text-align:right}
.g{display:grid;gap:56px 48px}
.t figure{margin:0}
.t img{display:block;width:100%;border-radius:36px;box-shadow:0 0 0 1px rgba(28,36,32,.10),0 24px 48px rgba(60,30,10,.16)}
.d img{border-radius:14px}
.t figcaption{display:flex;align-items:center;gap:12px;margin-top:20px;font:600 26px/1.3 Poppins;color:#1C2420}
.t figcaption b{font:600 18px/1 Inter;color:#fff;background:#B8431F;border-radius:8px;padding:6px 8px}
.t figcaption span{margin-left:auto;font:500 20px/1 Inter;color:#5F6964}
.note{grid-column:span 1;border-radius:36px;background:#1C2420;color:#FFF4E0;padding:40px 36px;display:flex;flex-direction:column;gap:18px}
.note h2{margin:0;font:600 36px/1.2 Poppins}
.note li{font:500 24px/1.45 Inter;color:rgba(255,244,224,.82);margin-bottom:10px}
.note ul{padding-left:20px;margin:0}
"""
def tile(f,title,sid,n,desk=False):
    return f'<div class="t{" d" if desk else ""}"><figure><img src="../shots/{f}.png"><figcaption><b>{n:02d}</b>{title}<span>{sid}</span></figcaption></figure></div>'
def mobile():
    tiles="".join(tile(f,t,s,i+1) for i,(f,t,s) in enumerate(MOB))
    note=('<div class="note"><h2>Villager app rules</h2><ul><li>≤ 5 words a screen, in Telugu script</li><li>Every prompt spoken; 56 px replay always top right</li>'
          '<li>152 px mic · 72 px yes / no</li><li>One main action per screen</li><li>A designed state for offline, mic blocked and slow AI</li></ul></div>')
    return f'<div class="b" style="width:3760px"><div class="h"><img src="../assets/logo/lockup-horizontal.svg"><span class="sp"></span><div><h1>Villager app · mobile</h1><p>11 screens · 390 × 844 · Telugu first, English helper · Kondapur GP sample data</p></div></div><div class="g" style="grid-template-columns:repeat(6,1fr)">{tiles}{note}</div></div>'
def desktop():
    tiles="".join(tile(f,t,s,i+12,True) for i,(f,t,s) in enumerate(DESK))
    return f'<div class="b" style="width:3120px"><div class="h"><img src="../assets/logo/lockup-horizontal.svg"><span class="sp"></span><div><h1>Panchayat console &amp; web · desktop</h1><p>7 screens + design system · 1440 × 900 · sarpanch, secretary, meeting mode, landing</p></div></div><div class="g" style="grid-template-columns:repeat(2,1fr)">{tiles}</div></div>'
async def main():
    out = ROOT/"boards"; out.mkdir(exist_ok=True)
    (out/"mobile-board.html").write_text(f"<!doctype html><meta charset=utf-8><style>{CSS}</style>"+mobile())
    (out/"desktop-board.html").write_text(f"<!doctype html><meta charset=utf-8><style>{CSS}</style>"+desktop().replace('<img src="../shots/18-landing.png">','<img src="../shots/18-landing-hero.png">').replace('<img src="../shots/19-design-system.png">','<img src="../shots/19-design-system-top.png">'))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        # landing hero crop
        ctx = await b.new_context(viewport={"width":1440,"height":900}, device_scale_factor=2); pg = await ctx.new_page()
        await pg.goto((ROOT/"screens"/"18-landing.html").as_uri()); await pg.evaluate("document.fonts.ready"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(ROOT/"shots"/"18-landing-hero.png"))
        await pg.goto((ROOT/"screens"/"19-design-system.html").as_uri()); await pg.evaluate("document.fonts.ready"); await pg.wait_for_timeout(300)
        await pg.evaluate("window.scrollTo(0, document.querySelector('h2:nth-of-type(5)')?.offsetTop - 40 || 0)")
        await pg.screenshot(path=str(ROOT/"shots"/"19-design-system-top.png")); await ctx.close()
        for name, w in (("mobile-board",3760),("desktop-board",3120)):
            ctx = await b.new_context(viewport={"width":w,"height":1000}, device_scale_factor=1); pg = await ctx.new_page()
            await pg.goto((out/f"{name}.html").as_uri()); await pg.evaluate("document.fonts.ready"); await pg.wait_for_timeout(500)
            await pg.screenshot(path=str(out/f"{name}.png"), full_page=True); await ctx.close(); print("board", name)
        await b.close()
asyncio.run(main())
