"""Check every built HTML page, including rankings pagination and regional maps."""
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

# Official game services, software credits and providers' own privacy documentation.
PUBLIC_HOSTS = {
    "robrun.win", "robrun.com", "kefirgames.com", "kefirgames.helpshift.com",
    "store.steampowered.com", "partner.steamgames.com", "leafletjs.com",
    "help.ahrefs.com", "policies.google.com", "privacy.microsoft.com", "www.cloudflare.com",
}


# Allow only the attribution destinations on the pages that use the data.
KEFIR_SCHEDULE = "https://steamcommunity.com/ogg/4262460/announcements/detail/712291399099220570"
SERVER_CREDITS = {
    "index.html": {"https://metaforge.app/"},
    "servers/index.html": {KEFIR_SCHEDULE, "https://metaforge.app/"},
    "sources/index.html": {KEFIR_SCHEDULE, "https://robrunstatus.com/", "https://creativecommons.org/licenses/by/4.0/"},
}


class PageLinks(HTMLParser):
    def __init__(self, page=""):
        super().__init__()
        self.credits = SERVER_CREDITS.get(page, set())
        self.unexpected = set()

    def handle_starttag(self, tag, attrs):
        if tag in {"a", "area"}:
            href = dict(attrs).get("href") or ""
            host = urlsplit(href).hostname
            if host and host not in PUBLIC_HOSTS and href not in self.credits:
                self.unexpected.add(host)


if __name__ == "__main__":
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("dist")
    pages = sorted(root.rglob("*.html"))
    if not pages:
        sys.exit(f"No HTML to audit under {root}")
    failed = False
    for page in pages:
        links = PageLinks(page.relative_to(root).as_posix())
        links.feed(page.read_text(encoding="utf-8"))
        if links.unexpected:
            failed = True
            print(page.relative_to(root), ", ".join(sorted(links.unexpected)))
    if failed:
        sys.exit("Unexpected outbound links found.")
    print(f"Checked {len(pages)} HTML files. All outbound links use approved hosts.")
