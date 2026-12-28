"""Does the whole task in a real browser, the way an applicant would, and marks the result.

Needs: pip install playwright && playwright install chromium
"""
import json, os, pathlib, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).parent.parent
PLAN = """
const { caseFor } = require('./make'), { TESTERS } = require('./testers');
const c = caseFor(process.argv[1]); console.log(JSON.stringify(Object.values(TESTERS)[0](c)));
"""

def on_page(page, test, look):
    page.reload()
    for name in ("quantity", "phone", "note", "coupon", "date"):
        page.fill("#" + name, str(test[name]))
    for _ in range(test["presses"]):
        page.click("#save")
    if look == "accepted":
        return "accepted" if page.inner_text("#message") == "Saved." else "refused"
    row = page.locator("#orders tr").first
    if test["newQuantity"] is not None:
        row.locator("input").fill(str(test["newQuantity"]))
        row.get_by_text("Change", exact=True).click()
    if test["cancel"]:
        row.get_by_text("Cancel order").click()
    if look == "orders":
        return page.inner_text("#count")
    if look == "dayTotal":
        return page.inner_text("#sum")
    if look == "note":
        return row.locator("td").nth(4).text_content()
    return row.locator("td").nth(5).inner_text().removeprefix("Rs ")

def main(codes):
    with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
        for code in codes:
            folder = pathlib.Path(tmp) / code
            subprocess.run(["node", "make.js", code, str(folder)], cwd=ROOT, check=True, capture_output=True)
            plan = json.loads(subprocess.run(["node", "-e", PLAN, code], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
            errors = []
            desk, hand = browser.new_page(), browser.new_page()
            for page, name in ((desk, "2-order-desk"), (hand, "3-hand-in")):
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.goto((folder / "applicant" / f"{name}.html").as_uri())
            looks = {r["id"]: r["look"] for r in hand.evaluate("RULES")}
            for f in plan["findings"]:
                box = hand.locator(f"#rule{f['rule']}")
                box.locator("[name=verdict]").select_option(f["verdict"])
                if f["verdict"] != "broken":
                    continue
                t = f["test"]
                for name in ("quantity", "phone", "note", "coupon", "date", "presses"):
                    box.locator(f"[name={name}]").fill(str(t[name]))
                if t["newQuantity"] is not None:
                    box.locator("[name=newQuantity]").fill(str(t["newQuantity"]))
                box.locator("[name=cancel]").set_checked(t["cancel"])
                saw = on_page(desk, t, looks[f["rule"]])      # read from the real page, not from the plan
                for name, value in (("saw", saw), ("should", f["should"])):
                    field = box.locator(f"[name={name}]")
                    field.select_option(value) if looks[f["rule"]] == "accepted" else field.fill(value)
            hand.select_option("#first", str(plan["fixFirst"]))
            with hand.expect_download() as d:
                hand.click("#download")
            d.value.save_as(folder / "findings.json")
            out = subprocess.run(["node", "mark.js", str(folder / "KEY-do-not-send.json"), str(folder / "findings.json")], cwd=ROOT, check=True, capture_output=True, text=True).stdout
            print(out.splitlines()[0], "| page errors:", len(errors))
            assert not errors and ": 100 of 100" in out, out
        browser.close()

if __name__ == "__main__":
    main(sys.argv[1:] or ["B1", "B2", "B3"])
