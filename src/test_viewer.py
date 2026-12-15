"""楠井様邸ビューアをヘッドレスで操作し、実行時エラーと画面を確認する。"""
import sys
from pathlib import Path

from playwright.sync_api import Page
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
SHOTS = HERE / "shots"
PLAN_KEYS = ("existing", "A", "B", "C", "D")
LOAD_TIMEOUT_MS = 60000
SETTLE_MS = 700
MOBILE = {"width": 390, "height": 844}
DESKTOP = {"width": 1280, "height": 860}


def open_viewer(page: Page, url: str) -> None:
    """ビューアを開き、読み込み完了とヘルプを閉じるところまで進める。"""
    page.goto(url)
    page.wait_for_selector("#loader", state="hidden", timeout=LOAD_TIMEOUT_MS)
    if page.is_visible("#helpok"):
        page.click("#helpok")
    page.wait_for_timeout(SETTLE_MS)


def shot(page: Page, name: str) -> None:
    """スクリーンショットを保存する。"""
    page.wait_for_timeout(SETTLE_MS)
    page.screenshot(path=str(SHOTS / f"{name}.png"))


def check_plans(page: Page, tag: str) -> None:
    """各案を切り替え、1F/2F と家相表示を撮る。"""
    page.click("#t-kaso")
    page.wait_for_timeout(SETTLE_MS)
    shot(page, f"{tag}_kaso_sheet")
    page.keyboard.press("Escape")
    for key in PLAN_KEYS:
        page.click(f"#pseg button[data-p='{key}']")
        page.click("#seg button[data-m='1F']")
        shot(page, f"{tag}_{key}_1F_kaso")
        page.click("#seg button[data-m='2F']")
        shot(page, f"{tag}_{key}_2F_kaso")
        if page.is_visible("#phseg"):
            page.click("#phseg button[data-ph='future']")
            shot(page, f"{tag}_{key}_2F_future")
            page.click("#phseg button[data-ph='now']")
    page.click("#t-kaso")


def check_guide(page: Page, tag: str) -> None:
    """案の説明シートを開き、計算結果が出ることを確かめる。"""
    page.click("#pseg button[data-p='D']")
    page.click("#guidebtn")
    page.wait_for_selector("#g-kaso", timeout=LOAD_TIMEOUT_MS)
    shot(page, f"{tag}_guide_D")
    page.click("#g-kaso")
    page.wait_for_selector("#k-o", timeout=LOAD_TIMEOUT_MS)
    page.click("#k-o button[data-o='B']")
    shot(page, f"{tag}_kaso_sheet_B")
    page.click("#k-close")
    page.click("#t-kaso")
    page.keyboard.press("Escape")


def check_edit_and_walk(page: Page, tag: str) -> None:
    """家具の追加・回転と内見の移動を行う。"""
    page.click("#seg button[data-m='1F']")
    page.click("#t-edit")
    page.click(".pal button[data-p='0']")
    page.click("#rotR")
    shot(page, f"{tag}_edit")
    page.click("#done")
    page.keyboard.press("Escape")
    page.click("#walkbtn")
    page.wait_for_timeout(SETTLE_MS)
    page.keyboard.down("w")
    page.wait_for_timeout(1500)
    page.keyboard.up("w")
    page.click("#chips button >> nth=2")
    shot(page, f"{tag}_walk")
    page.click("#wlv button[data-l='2F']")
    page.wait_for_timeout(SETTLE_MS)
    page.click("#wexit")


def run(viewport: dict, tag: str, url: str) -> list:
    """1つの画面サイズで一連の操作を行い、エラーを返す。"""
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge", args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport=viewport)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        open_viewer(page, url)
        shot(page, f"{tag}_start")
        check_plans(page, tag)
        check_guide(page, tag)
        check_edit_and_walk(page, tag)
        browser.close()
    return errors


def main() -> int:
    """モバイルとデスクトップで試験し、エラー件数を終了コードにする。"""
    SHOTS.mkdir(exist_ok=True)
    url = (HERE / "index.html").as_uri()
    total = []
    for viewport, tag in ((MOBILE, "m"), (DESKTOP, "d")):
        errs = run(viewport, tag, url)
        print(f"{tag}: errors {len(errs)}")
        for line in errs:
            print("  ", line)
        total += errs
    return 1 if total else 0


if __name__ == "__main__":
    sys.exit(main())
