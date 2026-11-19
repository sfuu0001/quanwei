"""
把「本地全量菜品 + 用户新增的 14 道菜」批量 upsert 到云端 dishes 表。

为什么连本地全量一起推：
  云端当前只有 50 条，App 启动会 pullDishes 覆盖本地 127 条 → 会「丢菜」。
  先推全量保证云端 ⊇ 本地，再追加新菜，App 拉取后菜品只增不减。
"""
import json
import subprocess
import sys

BASE = "http://8.218.78.55/.cloud/database/rest/dishes"
KEY = "wbpk_6dcf0ea44fcc5a8a406ad1bdead4234030f99a8f"
IFACE = "192.168.10.208"

DISH_COLUMNS = ["id", "name", "enName", "category", "subCategory", "price",
                "originalPrice", "available", "orderType", "isPopular", "isChefSpecial"]


def dish_to_row(d):
    payload = {k: v for k, v in d.items() if k not in DISH_COLUMNS}
    return {
        "id": d["id"],
        "name": d["name"],
        "en_name": d.get("enName") or "",
        "category": d.get("category"),
        "sub_category": d.get("subCategory") or None,
        "price": d.get("price"),
        "original_price": d.get("originalPrice"),
        "available": d.get("available", True),
        "order_type": d.get("orderType") or "delivery",
        "is_popular": bool(d.get("isPopular", False)),
        "is_chef_special": bool(d.get("isChefSpecial", False)),
        "sort_index": d.get("sortIndex", 0),
        "payload": payload,
    }


# 用户新增的 14 道菜（价格为我按家常菜定价的初始值，商家可随时在后台改）
NEW_DISHES = [
    # (名称, 英文名, 分类, 子类名, 价格, 描述, 标签, 备餐时长, 角标)
    ("快炒黄牛肉", "Stir-fried Beef", "mains", "家常热菜", 48,
     "精选黄牛里脊逆纹切片，猛火快炒锁住肉汁，配青红椒与蒜苗，锅气十足。",
     ["猛火快炒", "鲜嫩多汁", "下饭首选"], "约8m", "现炒"),
    ("干煸藕丝", "Dry-fried Lotus Root", "snacks", "凉菜小食", 22,
     "洪湖莲藕手工切丝，低温慢煸至金黄干香，佐干辣椒与花椒，越嚼越香。",
     ["干香酥脆", "微麻微辣", "素食友好"], "约6m", "下酒"),
    ("皮蛋豆腐", "Century Egg with Tofu", "snacks", "凉菜小食", 16,
     "内酯豆腐搭配溏心皮蛋，淋上蒜泥香醋与现炸辣油，清凉爽口。",
     ["清凉爽口", "开胃前菜"], "约3m", ""),
    ("肉丝拌川", "Shredded Pork Noodles", "mains", "家常热菜", 26,
     "手工碱水川面配爆炒肉丝、韭黄与笋丝，酱香浓郁，拌开更入味。",
     ["酱香浓郁", "面食主食"], "约7m", ""),
    ("椒盐虾", "Salt & Pepper Shrimp", "mains", "家常热菜", 42,
     "鲜活海虾裹薄浆酥炸，撒现炒椒盐与葱花，外壳酥脆虾肉弹嫩。",
     ["酥脆椒香", "鲜活海虾"], "约9m", ""),
    ("椒盐大虾", "Salt & Pepper Prawns", "mains", "家常热菜", 58,
     "大规格对虾现炸，椒盐炒香后急速翻裹，一口咬下爆汁。",
     ["大虾", "酥脆椒香", "宴客硬菜"], "约10m", "招牌"),
    ("红萝卜炖牛腩", "Braised Beef Brisket with Carrot", "mains", "家常热菜", 56,
     "牛腩与红萝卜小火慢炖九十分钟，汤浓肉酥，萝卜吸满肉香。",
     ["慢炖", "汤浓肉酥", "暖胃"], "约12m", ""),
    ("排骨玉米", "Pork Ribs with Corn", "mains", "家常热菜", 42,
     "肋排与甜玉米同煲，汤色清亮带甜，排骨软烂脱骨。",
     ["清甜", "煲汤", "老少皆宜"], "约12m", ""),
    ("黑鸭煲", "Black Duck Claypot", "mains", "家常热菜", 68,
     "老鸭配秘制黑酱与药材砂锅慢煨，酱香厚重，鸭肉酥烂。",
     ["砂锅慢煨", "酱香厚重", "滋补"], "约15m", "招牌"),
    ("清炒虾", "Stir-fried Shrimp", "mains", "家常热菜", 38,
     "虾仁急火清炒，只放少许盐与葱姜，最大程度保留鲜甜。",
     ["原味鲜甜", "少油清爽"], "约7m", ""),
    ("蒜椒炒上脑", "Garlic Pepper Beef Chuck", "mains", "家常热菜", 52,
     "牛上脑切片与蒜片、青椒猛火爆炒，肉香浓烈带蒜香。",
     ["爆炒", "蒜香浓烈"], "约8m", ""),
    ("铁板鱿鱼", "Sizzling Squid", "mains", "家常热菜", 38,
     "鲜鱿改刀上铁板，洋葱垫底滋滋作响，淋秘制酱汁撒辣椒面。",
     ["铁板", "滋滋作响", "夜宵必点"], "约8m", "现做"),
    ("辣皮子炖牛排", "Pepper Braised Beef Steak", "mains", "家常热菜", 78,
     "整块牛排用干辣椒皮子与豆瓣慢炖两小时，辣香深入纤维，肉质软糯。",
     ["慢炖", "辣香", "硬菜"], "约15m", "招牌"),
    ("辣皮子牛排骨", "Pepper Braised Beef Ribs", "mains", "家常热菜", 72,
     "牛排骨同款辣皮子慢炖，骨边肉最香，汤汁拌饭一绝。",
     ["慢炖", "辣香", "骨边肉"], "约15m", ""),
]


def build_new():
    out = []
    for i, (name, en, cat, sub, price, desc, tags, prep, badge) in enumerate(NEW_DISHES, 1):
        out.append({
            "id": f"dish-hot-{i:02d}",
            "name": name,
            "enName": en,
            "description": desc,
            "price": price,
            "category": cat,
            "subCategory": "home-style",
            "subCategoryName": sub,
            "orderType": "delivery",
            "available": True,
            "isPopular": False,
            "isChefSpecial": badge == "招牌",
            "sortIndex": 900 + i,
            "flavorTags": tags,
            "prepTime": prep,
            "badgeText": badge,
            "typeTag": "外卖",
            "imageUrl": "",
            "nutrition": {"protein": "", "calories": ""},
            "discountTag": "",
            "barcode": "",
        })
    return out


def post(rows):
    """分批 upsert 到 PostgREST"""
    CHUNK = 40
    ok = 0
    for i in range(0, len(rows), CHUNK):
        chunk = rows[i:i + CHUNK]
        body = json.dumps(chunk, ensure_ascii=False)
        cmd = [
            "curl", "-s", "--interface", IFACE, "--max-time", "90",
            "-X", "POST", BASE,
            "-H", "Content-Type: application/json",
            "-H", f"x-wb-webapp-access-key: {KEY}",
            "-H", "Prefer: resolution=merge-duplicates,return=minimal",
            "--data-binary", "@-",
        ]
        r = subprocess.run(cmd, input=body.encode("utf-8"), capture_output=True)
        out = (r.stdout or b"").decode("utf-8", "ignore").strip()
        err = (r.stderr or b"").decode("utf-8", "ignore").strip()
        status = "OK" if not out or out == "" else out[:200]
        print(f"  批次 {i//CHUNK+1}: {len(chunk)} 条 -> {status}" + (f" | stderr={err[:100]}" if err else ""))
        if out and '"code"' in out:
            print("  ⚠ 服务端返回错误，中止")
            return False
        ok += len(chunk)
    print(f"  共提交 {ok} 条")
    return True


def count():
    cmd = ["curl", "-s", "--interface", IFACE, "--max-time", "30",
           f"{BASE}?select=id", "-H", f"x-wb-webapp-access-key: {KEY}"]
    r = subprocess.run(cmd, capture_output=True)
    try:
        return len(json.loads((r.stdout or b"[]").decode("utf-8")))
    except Exception:
        return -1


if __name__ == "__main__":
    local = json.load(open(".verify/local-dishes.json", encoding="utf-8"))
    print(f"本地菜品: {len(local)} 条")
    new = build_new()
    print(f"新增菜品: {len(new)} 条 -> {', '.join(d['name'] for d in new)}")

    # 合并：新菜优先（同 id 覆盖），本地在前
    merged = {}
    for d in local:
        merged[d["id"]] = d
    for d in new:
        merged[d["id"]] = d
    rows = [dish_to_row(d) for d in merged.values()]
    print(f"合计待推: {len(rows)} 条（去重后）")

    before = count()
    print(f"云端推前: {before} 条")
    if not post(rows):
        sys.exit(1)
    after = count()
    print(f"云端推后: {after} 条")
    print(f"新增净增: {after - before}")
