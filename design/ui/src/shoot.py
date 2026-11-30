#!/usr/bin/env python3
"""Screenshot every screens/*.html. Mobile (NN < 12) at 390x844, desktop at 1440x900, landing full-page."""
import sys, pathlib, asyncio
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
async def main(only):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox","--force-color-profile=srgb"])
        for f in sorted((ROOT/"screens").glob("*.html")):
            if only and not any(f.name.startswith(o) for o in only): continue
            n = f.name.split("-")[0]
            mobile = n.isdigit() and int(n) <= 11
            vp = {"width":390,"height":844} if mobile else {"width":1440,"height":900}
            ctx = await b.new_context(viewport=vp, device_scale_factor=2)
            pg = await ctx.new_page()
            await pg.goto(f.as_uri()); await pg.evaluate("document.fonts.ready"); await pg.wait_for_timeout(250)
            await pg.add_style_tag(content="*{animation-play-state:paused!important}")
            full = n in ("18","19")
            await pg.screenshot(path=str(ROOT/"shots"/(f.stem+".png")), full_page=full)
            await ctx.close(); print("shot", f.stem)
        await b.close()
asyncio.run(main(sys.argv[1:]))
