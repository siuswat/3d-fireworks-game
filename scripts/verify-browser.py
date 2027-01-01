#!/usr/bin/env python3
"""Headless Chromium WebGL & iPad Air verification script for PyroBay 3D."""

import argparse
import os
import struct
import sys
import zlib
from playwright.sync_api import sync_playwright

DEFAULT_SHOT_DIR = (
    "/home/antigravity/.gemini/jetski/brain/"
    "v1/default/jetski_remote_agents_3p_devbox/"
    "7398046e-f067-40f7-bde0-65353aa436da/scratch"
)


def assert_true(cond: bool, msg: str) -> None:
    if not cond:
        raise AssertionError(f"FAIL: {msg}")
    print(f"OK: {msg}")


def png_non_blank_stats(path: str) -> tuple[int, float, float]:
    """Read raw PNG bytes using stdlib only and return (size_bytes, mean_luma, std_luma)."""
    size_bytes = os.path.getsize(path)
    with open(path, "rb") as f:
        data = f.read()
    pos = 8
    idat = bytearray()
    width = height = 0
    bit_depth = color_type = 0
    while pos < len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        ctype = data[pos + 4 : pos + 8]
        chunk = data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type = struct.unpack(">IIBB", chunk[:10])
        elif ctype == b"IDAT":
            idat.extend(chunk)
        elif ctype == b"IEND":
            break
    if width == 0 or height == 0 or bit_depth != 8:
        return size_bytes, 0.0, 0.0
    bpp = 4 if color_type == 6 else 3
    raw = zlib.decompress(bytes(idat))
    stride = width * bpp + 1
    samples = []
    # Sample every 16th row and 16th col (unfiltered approx only when filter==0; use simple raw check)
    for y in range(0, height, 16):
        row_start = y * stride
        if raw[row_start] != 0:
            continue
        for x in range(0, width, 16):
            i = row_start + 1 + x * bpp
            r, g, b = raw[i], raw[i + 1], raw[i + 2]
            samples.append(0.299 * r + 0.587 * g + 0.114 * b)
    if not samples:
        return size_bytes, 1.0, 1.0
    mean = sum(samples) / len(samples)
    var = sum((s - mean) ** 2 for s in samples) / len(samples)
    return size_bytes, mean, var ** 0.5


def take_paused_shot(page, path: str, label: str) -> None:
    page.evaluate("() => { window.__pyrobay.setPaused(true); window.__pyrobay.renderFrame(); }")
    page.wait_for_timeout(120)
    page.screenshot(path=path, animations="disabled", timeout=60000)
    page.evaluate("() => window.__pyrobay.setPaused(false)")
    size_bytes, mean_luma, std_luma = png_non_blank_stats(path)
    assert_true(size_bytes > 15000, f"[{label}] screenshot non-blank ({size_bytes} bytes, mean={mean_luma:.1f}, std={std_luma:.1f})")


def run_no_zoom_checks(page) -> None:
    meta = page.evaluate(
        "() => document.querySelector('meta[name=\"viewport\"]')?.getAttribute('content') || ''"
    )
    assert_true("maximum-scale=1.0" in meta, "viewport meta includes maximum-scale=1.0")
    assert_true("user-scalable=no" in meta, "viewport meta includes user-scalable=no")
    assert_true("viewport-fit=cover" in meta, "viewport meta includes viewport-fit=cover")

    ta = page.evaluate(
        """() => ({
          html: getComputedStyle(document.documentElement).touchAction,
          body: getComputedStyle(document.body).touchAction,
          canvas: getComputedStyle(document.getElementById('pyrobay-canvas')).touchAction,
          btn: getComputedStyle(document.getElementById('tool-light')).touchAction,
          dialog: getComputedStyle(document.getElementById('help-dialog')).touchAction,
        })"""
    )
    assert_true(ta["html"] == "manipulation", f"html touchAction={ta['html']}")
    assert_true(ta["body"] == "manipulation", f"body touchAction={ta['body']}")
    assert_true(ta["canvas"] == "none", f"canvas touchAction={ta['canvas']}")
    assert_true(ta["btn"] == "manipulation", f"button touchAction={ta['btn']}")
    assert_true(ta["dialog"] == "manipulation", f"dialog touchAction={ta['dialog']}")

    bad_inputs = page.evaluate(
        """() => {
          const out = [];
          document.querySelectorAll('input, select, textarea').forEach((el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            if (r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden') {
              const fs = parseFloat(cs.fontSize);
              if (fs < 16) out.push({ id: el.id, fs });
            }
          });
          return out;
        }"""
    )
    assert_true(len(bad_inputs) == 0, f"visible form fields >=16px (bad={bad_inputs})")

    page.click("#btn-settings")
    page.wait_for_timeout(120)
    settings_ovf = page.evaluate(
        """() => {
          const p = document.getElementById('settings-popover');
          const bad = [];
          p.querySelectorAll('input, select, textarea').forEach((el) => {
            const fs = parseFloat(getComputedStyle(el).fontSize);
            if (fs < 16) bad.push({ id: el.id, fs });
          });
          return { overflow: p.scrollWidth > p.clientWidth + 1, bad };
        }"""
    )
    assert_true(not settings_ovf["overflow"], "settings popover has no horizontal overflow")
    assert_true(len(settings_ovf["bad"]) == 0, f"settings popover fields >=16px ({settings_ovf['bad']})")
    page.keyboard.press("Escape")
    page.wait_for_timeout(80)

    ev = page.evaluate(
        """() => {
          const res = {};
          for (const name of ['gesturestart', 'gesturechange', 'gestureend']) {
            const e = new Event(name, { cancelable: true, bubbles: true });
            document.dispatchEvent(e);
            res[name] = e.defaultPrevented;
          }

          const mkTouch = (id, x, y, target) => new Touch({
            identifier: id, target, clientX: x, clientY: y, pageX: x, pageY: y,
          });
          const header = document.querySelector('.hud-pill');
          const t1 = mkTouch(1, 20, 20, header);
          const t2 = mkTouch(2, 60, 20, header);

          const ts2 = new TouchEvent('touchstart', { cancelable: true, bubbles: true, touches: [t1, t2] });
          document.dispatchEvent(ts2);
          res.twoTouchStart = ts2.defaultPrevented;

          const tm2 = new TouchEvent('touchmove', { cancelable: true, bubbles: true, touches: [t1, t2] });
          document.dispatchEvent(tm2);
          res.twoTouchMove = tm2.defaultPrevented;

          const ts1 = new TouchEvent('touchstart', { cancelable: true, bubbles: true, touches: [t1] });
          document.dispatchEvent(ts1);
          res.oneTouchStart = ts1.defaultPrevented;

          const wheelCtrl = new WheelEvent('wheel', { cancelable: true, bubbles: true, ctrlKey: true, deltaY: -120 });
          header.dispatchEvent(wheelCtrl);
          res.wheelCtrl = wheelCtrl.defaultPrevented;

          const wheelDlg = new WheelEvent('wheel', { cancelable: true, bubbles: true, ctrlKey: false, deltaY: 80 });
          document.getElementById('help-dialog').dispatchEvent(wheelDlg);
          res.wheelDialog = wheelDlg.defaultPrevented;

          const keyPlus = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, key: '+', metaKey: true });
          window.dispatchEvent(keyPlus);
          res.keyMetaPlus = keyPlus.defaultPrevented;

          const keyZero = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, key: '0', ctrlKey: true });
          window.dispatchEvent(keyZero);
          res.keyCtrlZero = keyZero.defaultPrevented;

          header.dispatchEvent(new TouchEvent('touchend', { cancelable: true, bubbles: true, touches: [] }));
          const dblChrome = new TouchEvent('touchend', { cancelable: true, bubbles: true, touches: [] });
          header.dispatchEvent(dblChrome);
          res.dblTapChrome = dblChrome.defaultPrevented;

          const btn = document.getElementById('tool-light');
          btn.dispatchEvent(new TouchEvent('touchend', { cancelable: true, bubbles: true, touches: [] }));
          const dblBtn = new TouchEvent('touchend', { cancelable: true, bubbles: true, touches: [] });
          btn.dispatchEvent(dblBtn);
          res.dblTapButton = dblBtn.defaultPrevented;

          return res;
        }"""
    )
    assert_true(ev["gesturestart"] and ev["gesturechange"] and ev["gestureend"], "gesture* blocked")
    assert_true(ev["twoTouchStart"] and ev["twoTouchMove"], "2-touch pinch events blocked")
    assert_true(ev["wheelCtrl"], "ctrlKey wheel pinch blocked")
    assert_true(ev["keyMetaPlus"] and ev["keyCtrlZero"], "Meta+ / Ctrl+0 zoom shortcuts blocked")
    assert_true(ev["dblTapChrome"], "rapid double-tap on non-interactive chrome blocked")
    assert_true(not ev["oneTouchStart"], "1-touch touchstart unblocked")
    assert_true(not ev["wheelDialog"], "non-ctrlKey dialog wheel unblocked")
    assert_true(not ev["dblTapButton"], "rapid double-tap on enabled button unblocked")


def run_hud_geometry_checks(page, vp_h: int, label: str) -> None:
    geom = page.evaluate(
        """() => {
          const topLeft = document.querySelector('.hud-top-left').getBoundingClientRect();
          const topRight = document.querySelector('.hud-top-right').getBoundingClientRect();
          const dock = document.querySelector('.hud-dock').getBoundingClientRect();
          const fwCount = document.querySelectorAll('#firework-tray [data-fw-kind]').length;
          const pinned = ['tool-fuse', 'tool-light', 'tool-edit'].every((id) => {
            const r = document.getElementById(id).getBoundingClientRect();
            return r.width >= 44 && r.height >= 44 && r.right <= window.innerWidth + 1;
          });
          const smallBtns = [];
          document.querySelectorAll('button').forEach((b) => {
            const r = b.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44)) {
              smallBtns.push({ id: b.id || b.dataset.fwKind, w: Math.round(r.width), h: Math.round(r.height) });
            }
          });
          return {
            topH: Math.max(topLeft.height, topRight.height),
            dockH: dock.height,
            fwCount,
            pinned,
            smallBtns,
            pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          };
        }"""
    )
    max_bar = vp_h * 0.12
    assert_true(geom["topH"] < max_bar, f"[{label}] top bar height {geom['topH']:.1f}px < {max_bar:.1f}px (12%)")
    assert_true(geom["dockH"] < max_bar, f"[{label}] bottom dock height {geom['dockH']:.1f}px < {max_bar:.1f}px (12%)")
    assert_true(geom["fwCount"] == 11, f"[{label}] all 11 firework buttons present ({geom['fwCount']})")
    assert_true(geom["pinned"], f"[{label}] Fuse/Light/Edit pinned & >=44px")
    assert_true(len(geom["smallBtns"]) == 0, f"[{label}] all dock/top buttons >=44px ({geom['smallBtns']})")
    assert_true(not geom["pageOverflow"], f"[{label}] no horizontal page overflow")


def run_interactive_flows(page, shot_dir: str) -> None:
    summary = page.evaluate("() => window.__pyrobay.getSummary()")
    assert_true(summary["fireworks"] == 3 and summary["segments"] == 2 and summary["armed"] == 3,
                f"Welcome Trio loaded ({summary})")
    spec = summary.get("spectators", {})
    assert_true(spec.get("adults", 0) >= 15 and spec.get("kids", 0) >= 10,
                f"Lakeside spectators present ({spec})")

    take_paused_shot(page, os.path.join(shot_dir, "ipad-landscape-landing.png"), "landscape landing")

    # Light starter fountain & step simulation deterministically
    page.click("#tool-light")
    page.evaluate("() => { window.__pyrobay.setPaused(true); window.__pyrobay.igniteById('w-fountain', true); window.__pyrobay.stepSim(0.6); }")
    s_mid = page.evaluate("() => window.__pyrobay.getSummary()")
    assert_true(s_mid["activeSparks"] > 40, f"Fountain emitting live sparks ({s_mid['activeSparks']})")

    # Advance 2.2s more so fuse cord (~2.8m @ 2 m/s = ~1.4s) reaches cake
    page.evaluate("() => window.__pyrobay.stepSim(2.2)")
    fws_after = page.evaluate("() => window.__pyrobay.getFireworks()")
    cake = next(f for f in fws_after if f["id"] == "w-cake")
    assert_true(cake["state"] in ("burning", "firing", "spent"), f"Fuse chain propagated to cake (state={cake['state']})")

    # Re-Arm restores all props cleanly
    page.evaluate("() => window.__pyrobay.reArmAll()")
    s_rearm = page.evaluate("() => window.__pyrobay.getSummary()")
    assert_true(s_rearm["armed"] == 3 and s_rearm["burning"] == 0 and s_rearm["firing"] == 0,
                f"Re-Arm restored all 3 fireworks ({s_rearm})")

    # Place Firecracker & Catherine Wheel on gravel pad
    ok1 = page.evaluate("() => window.__pyrobay.placeAtWorld('firecracker', -5.0, 2.0)")
    ok2 = page.evaluate("() => window.__pyrobay.placeAtWorld('wheel', 5.0, 2.0)")
    assert_true(ok1 and ok2, "Placed Firecracker and Catherine Wheel on valid ground")
    s_placed = page.evaluate("() => window.__pyrobay.getSummary()")
    assert_true(s_placed["fireworks"] == 5, f"Firework count increased to 5 ({s_placed['fireworks']})")

    # Load Grand Lake Symphony, Fire All, switch to Sky View, advance to peak burst
    page.evaluate("() => window.__pyrobay.loadPreset('grand-lake-symphony')")
    page.evaluate("() => window.__pyrobay.setCameraMode('spectator')")
    fired = page.evaluate("() => window.__pyrobay.fireAll()")
    assert_true(fired >= 18, f"Grand Lake Symphony fired {fired} fireworks")
    page.evaluate("() => window.__pyrobay.stepSim(1.7)")
    s_show = page.evaluate("() => window.__pyrobay.getSummary()")
    assert_true(s_show["activeSparks"] > 200, f"Grand Lake Symphony burst activeSparks={s_show['activeSparks']}")
    take_paused_shot(page, os.path.join(shot_dir, "ipad-landscape-show.png"), "landscape show")

    # First-Person mode check
    page.evaluate("() => window.__pyrobay.setCameraMode('firstPerson')")
    page.wait_for_timeout(120)
    fp_vis = page.evaluate(
        """() => ({
          joystick: !document.getElementById('fp-joystick').hidden,
          action: !document.getElementById('btn-fp-action').hidden,
          reticle: !document.getElementById('fp-reticle').hidden,
        })"""
    )
    assert_true(fp_vis["joystick"] and fp_vis["action"] and fp_vis["reticle"], "First-Person joystick/action/reticle visible")

    # Hide HUD cinema mode & restore
    page.click("#btn-hide-hud")
    page.wait_for_timeout(80)
    hud_off = page.evaluate(
        """() => ({
          hiddenClass: document.body.classList.contains('hud-hidden'),
          restoreVisible: !document.getElementById('btn-restore-hud').hidden,
        })"""
    )
    assert_true(hud_off["hiddenClass"] and hud_off["restoreVisible"], "Hide HUD hides bars and shows restore pill")
    page.click("#btn-restore-hud")
    page.wait_for_timeout(80)
    assert_true(not page.evaluate("() => document.body.classList.contains('hud-hidden')"), "Restore button shows HUD again")
    page.evaluate("() => window.__pyrobay.setPaused(false)")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:4173")
    parser.add_argument("--screenshots-dir", default=DEFAULT_SHOT_DIR)
    args = parser.parse_args()
    os.makedirs(args.screenshots_dir, exist_ok=True)

    console_errors = []
    page_errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-webgl",
                "--enable-unsafe-swiftshader",
                "--ignore-gpu-blocklist",
                "--no-sandbox",
            ],
        )

        # ---- iPad Air Landscape (1180x820) ----
        ctx = browser.new_context(viewport={"width": 1180, "height": 820}, has_touch=True, device_scale_factor=1)
        page = ctx.new_page()
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        page.goto(args.url, wait_until="networkidle", timeout=30000)
        page.wait_for_function("() => Boolean(window.__pyrobay)", timeout=15000)
        page.evaluate("() => window.__pyrobay.setPaused(true)")
        page.wait_for_timeout(200)

        run_no_zoom_checks(page)
        run_hud_geometry_checks(page, 820, "landscape 1180x820")
        run_interactive_flows(page, args.screenshots_dir)
        ctx.close()

        # ---- iPad Air Portrait (820x1180) ----
        ctx_p = browser.new_context(viewport={"width": 820, "height": 1180}, has_touch=True, device_scale_factor=1)
        page_p = ctx_p.new_page()
        page_p.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page_p.on("pageerror", lambda err: page_errors.append(str(err)))

        page_p.goto(args.url, wait_until="networkidle", timeout=30000)
        page_p.wait_for_function("() => Boolean(window.__pyrobay)", timeout=15000)
        page_p.evaluate("() => window.__pyrobay.setPaused(true)")
        page_p.wait_for_timeout(150)
        run_hud_geometry_checks(page_p, 1180, "portrait 820x1180")
        page_p.evaluate("() => { window.__pyrobay.loadPreset('pier-fan-finale'); window.__pyrobay.setCameraMode('spectator'); window.__pyrobay.fireAll(); window.__pyrobay.stepSim(1.7); }")
        take_paused_shot(page_p, os.path.join(args.screenshots_dir, "ipad-portrait-hud.png"), "portrait hud")
        ctx_p.close()

        browser.close()

    if console_errors:
        print("Console errors:", console_errors, file=sys.stderr)
    if page_errors:
        print("Page errors:", page_errors, file=sys.stderr)
    assert_true(len(console_errors) == 0, f"zero console.error ({len(console_errors)})")
    assert_true(len(page_errors) == 0, f"zero pageerror ({len(page_errors)})")
    print(f"ALL BROWSER CHECKS PASSED ({args.url})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
