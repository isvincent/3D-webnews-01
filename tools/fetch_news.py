#!/usr/bin/env python3
"""
楊梅高中「消息公佈欄」爬取程式 —— 讀出最近 N 天（預設 30 天）的最新消息。

資料來源：學校首頁的消息公佈欄是 ischool 系統以 AJAX 載入的，
本程式直接呼叫它背後的 JSON 介面（news_query_json.php），不需要解析 HTML。

用法：
    python tools/fetch_news.py                  # 最近 30 天，印在畫面上
    python tools/fetch_news.py --days 7         # 最近 7 天
    python tools/fetch_news.py --csv news.csv   # 另存成 CSV（Excel 可直接開）
    python tools/fetch_news.py --json news.json # 另存成 JSON
    python tools/fetch_news.py --attr 3         # 只看「最新消息」類別（1=公告 2=通知 22=升學 11=其他）
    python tools/fetch_news.py --site data/news.json --quiet  # 產生 3D 網站用的資料檔

只用 Python 標準函式庫，不需安裝任何套件（Python 3.8+）。
"""
import argparse
import csv
import json
import sys
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone

TW = timezone(timedelta(hours=8))  # GitHub Actions 跑在 UTC，日期一律以臺灣時間計算


def today_tw():
    return datetime.now(TW).date()

BASE = "https://www.ymhs.tyc.edu.tw/ischool/"
API = BASE + "widget/site_news/news_query_json.php"
# 首頁「消息公佈欄」區塊的 widget id（榮譽榜是 WID_221_2_49784cb6e6ebb319808a2b373903ebf671f235c4）
WIDGET_UID = "WID_221_2_cb433ea5c913a429e1cb34bda18d5c1a783fd5b6"
PAGE_SIZE = 50
HEADERS = {"User-Agent": "Mozilla/5.0 (news-reader script)"}


def fetch_page(page_num, uid=WIDGET_UID):
    form = {
        "field": "time",
        "order": "DESC",
        "pageNum": page_num,
        "maxRows": PAGE_SIZE,
        "keyword": "",
        "uid": uid,
        "tf": 1,
        "auth_type": "user",
    }
    data = urllib.parse.urlencode(form).encode()
    req = urllib.request.Request(API, data=data, headers=HEADERS, method="POST")
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.loads(resp.read().decode("utf-8-sig"))
    meta, items = payload[0], payload[1:]
    return meta, items


def news_link(item):
    if item.get("content_type") == "url" and item.get("content", "").strip():
        return item["content"].strip()
    return BASE + "public/news_view/show.php?nid=" + str(item["newsId"])


def parse_date(s):
    return datetime.strptime(s.strip(), "%Y/%m/%d").date()


def collect(days, attr=None):
    cutoff = today_tw() - timedelta(days=days)
    results, seen = [], set()
    page = 0
    while True:
        meta, items = fetch_page(page)
        if not items:
            break
        page_has_recent = False
        for it in items:
            d = parse_date(it["time"])
            if d >= cutoff:
                page_has_recent = True
                if attr is not None and str(it.get("attr")) != str(attr):
                    continue
                if it["newsId"] not in seen:
                    seen.add(it["newsId"])
                    results.append({
                        "日期": d.isoformat(),
                        "單位": (it.get("unit_name") or "").strip() or "無",
                        "類別": (it.get("attr_name") or "").strip() or "無",
                        "標題": it["title"].strip(),
                        "點閱": int(it.get("clicks") or 0),
                        "置頂": bool(it.get("top")),
                        "連結": news_link(it),
                        "newsId": it["newsId"],
                        "attr": str(it.get("attr") or ""),
                        "unit": str(it.get("unit") or ""),
                    })
        # 依日期新到舊排序；整頁都早於截止日（置頂舊文除外）就停止翻頁
        non_top = [it for it in items if not it.get("top")]
        if not page_has_recent and (non_top or page > 0):
            break
        page += 1
        if page >= int(meta.get("totalPages", 0)):
            break
    results.sort(key=lambda r: (r["日期"], int(r["newsId"])), reverse=True)
    return results, cutoff


def main():
    ap = argparse.ArgumentParser(description="讀出楊梅高中最近 N 天的最新消息")
    ap.add_argument("--days", type=int, default=30, help="往回幾天（預設 30）")
    ap.add_argument("--attr", type=int, help="類別代碼：3=最新消息 1=公告 2=通知 22=升學 11=其他")
    ap.add_argument("--csv", help="另存 CSV 檔名")
    ap.add_argument("--json", help="另存 JSON 檔名")
    ap.add_argument("--site", help="輸出 3D 網站用的資料檔（例如 data/news.json）")
    ap.add_argument("--quiet", action="store_true", help="不在畫面列出每則消息")
    args = ap.parse_args()

    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    news, cutoff = collect(args.days, args.attr)
    print(f"楊梅高中消息公佈欄：{cutoff} ~ {today_tw()}，共 {len(news)} 則\n")
    for n in ([] if args.quiet else news):
        pin = "📌" if n["置頂"] else "  "
        print(f"{pin}{n['日期']} [{n['類別']}][{n['單位']}] {n['標題']}")
        print(f"    {n['連結']}")

    if args.csv:
        with open(args.csv, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, fieldnames=list(news[0].keys()) if news else ["日期"])
            w.writeheader()
            w.writerows(news)
        print(f"\n已存成 CSV：{args.csv}")
    if args.json:
        with open(args.json, "w", encoding="utf-8") as f:
            json.dump(news, f, ensure_ascii=False, indent=2)
        print(f"已存成 JSON：{args.json}")
    if args.site:
        write_site(args.site, news, cutoff, args.days)
        print(f"已輸出網站資料：{args.site}")


def write_site(path, news, cutoff, days):
    """3D 網站讀的格式：英文欄位、附上產生時間與期間。"""
    site = {
        "source": "https://www.ymhs.tyc.edu.tw/",
        "board": "消息公佈欄",
        "generated": datetime.now(TW).isoformat(timespec="seconds"),
        "days": days,
        "from": cutoff.isoformat(),
        "to": today_tw().isoformat(),
        "count": len(news),
        "items": [{
            "id": int(n["newsId"]),
            "date": n["日期"],
            "attr": n["attr"],
            "attrName": n["類別"],
            "unit": n["unit"],
            "unitName": n["單位"],
            "title": n["標題"],
            "clicks": n["點閱"],
            "top": n["置頂"],
            "link": n["連結"],
        } for n in news],
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump(site, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
