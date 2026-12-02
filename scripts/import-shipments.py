"""Compare public Shipment facts. Save only matching game fields and local item IDs."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urljoin
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
WIKI = "https://robrunwiki.com/en/shipments/"
GAME = "https://robrungame.com/planner/"
GAME_DATA = "https://robrungame.com/assets/data/planner.json"
LOCAL_IDS = {
    "car_lift_1": "watchtower_1",
    "cargo_charge_workbench_upgrade_evaporator_1": "lab_speed_1",
    "cargo_charge_workbench_upgrade_refrigerant_1": "lab_speed_2",
    "cargo_open_workbench_upgrade_additional_slot_2": "lab_slot_1",
    "cargo_workbench_circular_saw_1": "cargo_open_workbench_circular_saw_1",
    "cargo_workbench_lab_table_1": "cargo_open_workbench_lab_table_1",
    "cargo_workbench_slot_1": "cargo_open_workbench_slot_1",
    "cargo_workbench_toolbox_1": "cargo_open_workbench_toolbox_1",
    "cargoproductionworkbenchupgradeconverter1": "item_cargo_production_workbench_upgrade_converter_1",
    "dp9_m2": "weapon_dp9_mk2",
    "drm14_m2": "weapon_drm14_mk2",
    "drm14_m3": "weapon_drm14_mk3",
    "lbr44_m2": "weapon_lbr44_mk2",
    "tag12k_m1": "tag12_m1",
    "tag12k_m2": "weapon_tag12_mk2",
    "tag12k_m3": "weapon_tag12_mk3",
    "vulture50_m1": "vulture_m1",
    "vulture50_m2": "vulture_m2",
    **{f"cargo_production_workbench_{tier}": f"item_cargo_production_workbench_{tier}" for tier in range(1, 4)},
    **{f"cargo_production_workbench_upgrade_{kind}_1": f"item_cargo_production_workbench_upgrade_{kind}_1"
       for kind in ("engine", "thermometer", "converter")},
}


def load(url):
    request = Request(url, headers={"User-Agent": "ROB RUN Companion data verification"})
    with urlopen(request, timeout=15) as response:
        return response.read().decode("utf-8")


def facts_wiki(node, branches):
    return {
        "branch": branches[node["c"]]["name"],
        "cost": node["r"],
        "tier": node["t"],
        "years": node["yr"],
        "prerequisites": sorted(x.lower() for x in node["q"]),
    }


def facts_game(node):
    return {
        "branch": node["group"],
        "cost": node["cash"],
        "tier": 0 if node["tier"] is None else node["tier"] + 1,
        "years": node["years"],
        "prerequisites": sorted(x.lower() for x in node["parents"]),
    }


def run(reviewed_on):
    html = load(WIKI)
    payload = re.search(r'<script[^>]*\bid="sp2-data"[^>]*>(.*?)</script>', html, re.S).group(1)
    wiki = json.loads(payload)
    game_json = load(GAME_DATA)
    game = json.loads(game_json)
    game_by_id = {node["id"].lower(): node for node in game}
    wiki_by_id = {node["i"].lower(): node for node in wiki["nodes"]}
    assert len(game_by_id) == len(game) and len(wiki_by_id) == len(wiki["nodes"])
    assert 150 <= len(wiki_by_id) <= 500 and 150 <= len(game_by_id) <= 500

    catalog = {item["id"].lower(): item for item in json.loads((ROOT / "src/data/items.json").read_text(encoding="utf-8"))}
    tool = {item["id"].lower(): item for item in json.loads((ROOT / "src/data/tool-game-data.json").read_text(encoding="utf-8"))["items"]}
    branches = wiki["branches"]
    nodes = {}
    excluded = {}
    for key, first in wiki_by_id.items():
        second = game_by_id.get(key)
        if second is None:
            excluded[key] = {"name": first["n"], "reason": "Only in the Wiki snapshot"}
            continue
        left, right = facts_wiki(first, branches), facts_game(second)
        different = [field for field in left if left[field] != right[field]]
        if different:
            excluded[key] = {"name": second["name"], "reason": "Sources disagree on " + ", ".join(different)}
            continue
        source_tool_id = "cargo_production_workbench_upgrade_converter_1" if key == "cargoproductionworkbenchupgradeconverter1" else key
        tool_item = tool.get(source_tool_id) or tool.get(LOCAL_IDS.get(key))
        catalog_id = LOCAL_IDS.get(key) or (tool_item or {}).get("catalogId") or key
        record = catalog.get(catalog_id.lower())
        node = {"id": key, "name": second["name"], **left}
        if record:
            node["catalogId"] = record["id"]
        if tool_item:
            node["toolId"] = tool_item["id"]
        if isinstance(second.get("url"), str) and re.fullmatch(r"/items/[a-z0-9-]+/", second["url"]):
            node["referenceUrl"] = urljoin(GAME, second["url"])
        if first.get("rl"):
            node["rarity"] = first["rl"]
        nodes[key] = node
    for key in game_by_id.keys() - wiki_by_id.keys():
        excluded[key] = {"name": game_by_id[key]["name"], "reason": "Only in the ROB RUN Game snapshot"}
    while missing := [key for key, node in nodes.items() if any(parent not in nodes for parent in node["prerequisites"])]:
        for key in missing:
            excluded[key] = {"name": nodes.pop(key)["name"], "reason": "Depends on a node outside the verified set"}

    counts = Counter(node["branch"] for node in nodes.values())
    snapshot = {
        "reviewedOn": reviewed_on,
        "sources": [
            {"name": "ROB RUN Wiki", "url": WIKI, "records": len(wiki_by_id), "sha256": hashlib.sha256(payload.encode()).hexdigest()},
            {"name": "ROB RUN Game", "url": GAME, "records": len(game_by_id), "sha256": hashlib.sha256(game_json.encode()).hexdigest()},
        ],
        "branches": [{"name": group["name"], "id": group["name"].lower(), "count": counts[group["name"]]}
                     for group in branches if counts[group["name"]]],
        "excluded": sorted(excluded.values(), key=lambda item: item["name"]),
        "nodes": list(nodes.values()),
    }
    (ROOT / "src/data/shipments.json").write_text(json.dumps(snapshot, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Compared {len(wiki_by_id)} / {len(game_by_id)} source records. Kept {len(nodes)} in {len(counts)} branches.")
    print(dict(counts))
    print(snapshot["excluded"])


if __name__ == "__main__":
    import argparse
    from datetime import date

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reviewed_on", type=date.fromisoformat)
    run(parser.parse_args().reviewed_on.isoformat())
