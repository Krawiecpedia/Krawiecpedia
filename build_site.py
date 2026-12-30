import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "plkrawiecpedia_pages_current.xml"
OUTPUT = ROOT / "pages-data.js"
NS = {"mw": "http://www.mediawiki.org/xml/export-0.11/"}


def main():
    if not SOURCE.is_file():
        raise FileNotFoundError("Nie znaleziono eksportu: " + str(SOURCE))

    root = ET.parse(SOURCE).getroot()
    pages = []
    for page in root.findall("mw:page", NS):
        revision = page.find("mw:revision", NS)
        if revision is None:
            continue
        text = revision.findtext("mw:text", default="", namespaces=NS)
        title = page.findtext("mw:title", default="", namespaces=NS)
        if title == "Krawiecpedia Wiki":
            text = text.replace(
                "Wszystko o krawcu i rzeczach pokrewnych.",
                "Wszystko w Krawcu, nic poza Krawcem, nic przeciw Krawcu",
            )
        pages.append(
            {
                "title": title,
                "ns": int(page.findtext("mw:ns", default="0", namespaces=NS)),
                "text": text,
                "updated": revision.findtext(
                    "mw:timestamp", default="", namespaces=NS
                ),
            }
        )

    payload = "window.WIKI_PAGES = " + json.dumps(
        pages, ensure_ascii=False, separators=(",", ":")
    ) + ";\n"
    OUTPUT.write_text(payload, encoding="utf-8")
    print("Zapisano {} stron do {}".format(len(pages), OUTPUT.name))


if __name__ == "__main__":
    main()
