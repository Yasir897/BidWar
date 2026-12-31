# test_api.py : simple test of every route. Run: python test_api.py
import threading
from app import app
import db

client = app.test_client()
passed = 0
failed = 0


def check(name, condition):
    global passed, failed
    if condition:
        passed = passed + 1
        print("PASS ", name)
    else:
        failed = failed + 1
        print("FAIL ", name)


def get(url):
    answer = client.get(url)
    data = answer.get_json()
    check("GET " + url + " is ok", answer.status_code == 200 and data["ok"] and data["sql"] != "")
    return data


def post(url, body=None):
    answer = client.post(url, json=body)
    data = answer.get_json()
    check("POST " + url + " " + str(body), answer.status_code == 200 and data["ok"] and data["sql"] != "")
    return data


def post_error(url, body, expected):
    # this request must fail with status 400 and a clean message
    answer = client.post(url, json=body)
    data = answer.get_json()
    good = answer.status_code == 400 and data["ok"] is False and expected in data["error"]
    good = good and "[" not in data["error"]
    check("ERROR " + url + " " + str(body) + " -> " + data.get("error", ""), good)


def test_reading():
    check("10 users", len(get("/api/users")["users"]) == 10)
    auctions = get("/api/auctions")["auctions"]
    check("10 auctions", len(auctions) == 10)
    check("next bid of auction 1 is 102000", auctions[0]["NextMinBid"] == 102000)
    check("seconds left", 10000 < auctions[0]["seconds_left"] <= 10800)
    one = get("/api/auctions/3")
    check("bids are newest first", [bid["Amount"] for bid in one["bids"]] == [90000, 86000, 83000, 80000])
    for bad in ["999", "abc"]:
        answer = client.get("/api/auctions/" + bad)
        check("auction " + bad + " gives 400", answer.status_code == 400 and not answer.get_json()["ok"])
    check("wrong address gives 404", client.get("/api/nothing").status_code == 404)
    check("wrong method gives 405", client.get("/api/bid").status_code == 405)


def test_bids():
    good = {"auction_id": 6, "user_id": 1, "amount": 25000}
    check("bid message", post("/api/bid", good)["message"] == "Bid accepted.")
    check("price was saved", get("/api/auctions/6")["auction"]["CurrentBid"] == 25000)
    post_error("/api/bid", {"auction_id": 6, "user_id": 2, "amount": 25100}, "too low")
    post_error("/api/bid", {"auction_id": 6, "user_id": 2, "amount": -5}, "too low")
    post_error("/api/bid", {"auction_id": 6, "user_id": 5, "amount": 30000}, "own item")
    post_error("/api/bid", {"auction_id": 6, "user_id": 2, "amount": 900000}, "enough balance")
    post_error("/api/bid", {"auction_id": 99, "user_id": 2, "amount": 100}, "Auction not found")
    post_error("/api/bid", {"auction_id": 6, "user_id": 99, "amount": 30000}, "User not found")
    for value in [None, "abc", "", 5.5, True, [1], "1; DROP TABLE Bids"]:
        post_error("/api/bid", {"auction_id": 6, "user_id": 2, "amount": value}, "whole number")
    post_error("/api/bid", {"auction_id": 6, "user_id": 2, "amount": 99999999999}, "too big")
    post_error("/api/bid", {}, "whole number")
    post_error("/api/bid", [1, 2], "JSON object")
    answer = client.post("/api/bid", data="{bad json", content_type="application/json")
    check("bad JSON gives 400", answer.status_code == 400 and not answer.get_json()["ok"])


def test_triggers():
    log = get("/api/log")["log"]
    check("log has names", log[0]["UserName"] == "Ali" and log[0]["ItemName"] == "Velvet Sofa")
    result = post("/api/try-delete", {"auction_id": 3})
    check("4 bids are still there", len(result["bids"]) == 4)
    check("4 new log rows", len(result["new_log"]) == 4)
    check("trigger message", result["message"] == "Bids cannot be deleted.")
    post_error("/api/try-delete", {"auction_id": 99}, "Auction not found")
    post_error("/api/try-delete", {}, "whole number")


def test_battle():
    unsafe = post("/api/battle", {"mode": "unsafe"})
    print("      ", unsafe)
    check("unsafe: both accepted", unsafe["ali"]["accepted"] and unsafe["sara"]["accepted"])
    check("unsafe: update is lost", unsafe["auction_says"] == 1200 and unsafe["real_highest"] == 1500)
    safe = post("/api/battle", {"mode": "safe"})
    print("      ", safe)
    check("safe: Sara is rejected", safe["ali"]["accepted"] and not safe["sara"]["accepted"])
    check("safe: Sara had to wait", safe["sara"]["end_ms"] >= 1900)
    check("safe: nothing is lost", safe["auction_says"] == 1500 and safe["real_highest"] == 1500)
    post_error("/api/battle", {"mode": "x"}, "mode must be")
    post_error("/api/battle", {"mode": [1]}, "mode must be")


def test_two_battles_together():
    answers = []

    def one_battle():
        data = app.test_client().post("/api/battle", json={"mode": "safe"}).get_json()
        answers.append(data)

    first = threading.Thread(target=one_battle)
    second = threading.Thread(target=one_battle)
    first.start()
    second.start()
    first.join()
    second.join()
    good = len(answers) == 2
    for data in answers:
        good = good and data["ok"] and data["ali"]["accepted"] and data["real_highest"] == 1500
    check("two battles at the same time", good)


def test_speed():
    if not get("/api/speed/status")["index_exists"]:
        post("/api/speed/index", {"action": "create"})
    post_error("/api/speed/index", {"action": "create"}, "already exists")
    seek = post("/api/speed/run", {"bidder_no": 777})
    post("/api/speed/index", {"action": "drop"})
    try:
        post_error("/api/speed/index", {"action": "drop"}, "Cannot drop")
        scan = post("/api/speed/run", {"bidder_no": 777})
    finally:
        post("/api/speed/index", {"action": "create"})
    print("      ", seek)
    print("      ", scan)
    check("with index: seek", seek["operator"] == "Index Seek" and seek["row_count"] == 20)
    check("without index: scan", scan["operator"] == "Clustered Index Scan" and scan["row_count"] == 20)
    check("index reads less", seek["logical_reads"] < 10 < scan["logical_reads"])
    post_error("/api/speed/run", {"bidder_no": "x"}, "whole number")
    post_error("/api/speed/index", {"action": "x"}, "action must be")


def test_security():
    count_sql = "SELECT (SELECT COUNT(*) FROM Bids) AS Bids, (SELECT COUNT(*) FROM BidLog) AS Logs"
    before = db.query(count_sql)
    allowed = [("bidder", "view_live"), ("bidder", "place_bid"), ("auditor", "read_log")]
    for role in ["bidder", "auditor"]:
        for action in ["view_live", "place_bid", "read_users", "read_log", "delete_bids"]:
            result = post("/api/security", {"role": role, "action": action})
            print("       allowed =", result["allowed"], "|", result["message"])
            check(role + " " + action, result["allowed"] == ((role, action) in allowed))
    check("security changed nothing", db.query(count_sql) == before)
    post_error("/api/security", {"role": "admin", "action": "read_log"}, "role must be")
    post_error("/api/security", {"role": "bidder", "action": "x"}, "action must be")


def test_sites():
    data = get("/api/sites")
    check("5 + 5 = 10 users", len(data["lahore"]) == 5 and len(data["karachi"]) == 5
          and len(data["all_sites"]) == 10)
    check("both checks passed", data["completeness"]["passed"] and data["disjointness"]["passed"])
    print("      ", data["categories"])


def test_cursor():
    post("/api/end-now", {"auction_id": 5})
    post("/api/end-now", {"auction_id": 8})
    post_error("/api/bid", {"auction_id": 5, "user_id": 1, "amount": 20000}, "ended")
    result = post("/api/close-expired")
    print("      ", result["messages"])
    check("one sold", get("/api/auctions/5")["auction"]["Status"] == "Sold")
    check("one unsold", get("/api/auctions/8")["auction"]["Status"] == "Unsold")
    users = get("/api/users")["users"]
    check("money moved", users[3]["Balance"] == 508000 and users[5]["Balance"] == 492000)
    post_error("/api/end-now", {"auction_id": 5}, "already closed")
    post_error("/api/end-now", {"auction_id": 99}, "Auction not found")
    check("nothing left to close", post("/api/close-expired")["messages"] == [])


post("/api/reset")
try:
    test_reading()
    test_bids()
    test_triggers()
    test_battle()
    test_two_battles_together()
    test_speed()
    test_security()
    test_sites()
    test_cursor()
finally:
    post("/api/reset")      # leave the database clean

check("database is clean", db.query("SELECT COUNT(*) AS Total FROM Bids")[0]["Total"] == 16)
check("index is present", get("/api/speed/status")["index_exists"])
print()
print("Passed:", passed, " Failed:", failed)
