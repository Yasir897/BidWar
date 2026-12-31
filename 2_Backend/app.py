# app.py : the web server of BidWar
# The rules of the auction live in SQL Server (views, functions, procedures,
# triggers). Python only calls them and sends the answer as JSON.
import os
import re
import time
import threading
import pyodbc
from flask import Flask, jsonify, render_template, request

import db

HERE = os.path.dirname(os.path.abspath(__file__))
FRONTEND = os.path.join(HERE, "..", "3_Frontend")

app = Flask(__name__,
            template_folder=os.path.join(FRONTEND, "templates"),
            static_folder=os.path.join(FRONTEND, "static"))
app.json.sort_keys = False      # keep the same column order as SQL

# Only one battle (or reset) can run at a time
battle_lock = threading.Lock()

BATTLE_AUCTION = 10             # the Mystery Box


# ---------------- Small helpers ----------------

def check_number(value, name):
    # accept 5 or "5", but not None, "abc", 5.5 or true
    try:
        number = int(str(value))
    except ValueError:
        raise ValueError(name + " must be a whole number.")
    if abs(number) > 2147483647:        # biggest INT in SQL Server
        raise ValueError(name + " is too big.")
    return number


def get_body():
    # read the JSON body of a POST request
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        raise ValueError("Please send a JSON object.")
    return body


def check_choice(value, choices, name):
    if value not in choices:
        raise ValueError(name + " must be one of: " + ", ".join(choices) + ".")
    return value


def check_auction(auction_id):
    rows = db.query("SELECT AuctionID, Status FROM Auctions WHERE AuctionID = ?", auction_id)
    if len(rows) == 0:
        raise ValueError("Auction not found.")
    return rows[0]


# ---------------- Errors ----------------

@app.errorhandler(pyodbc.Error)
def sql_error(error):
    return jsonify(ok=False, error=db.clean_error(error)), 400


@app.errorhandler(ValueError)
def input_error(error):
    return jsonify(ok=False, error=str(error)), 400


@app.errorhandler(404)
def page_not_found(error):
    return jsonify(ok=False, error="This address does not exist."), 404


@app.errorhandler(405)
def wrong_method(error):
    return jsonify(ok=False, error="Wrong method (GET or POST)."), 405


# ---------------- Page ----------------

@app.route("/")
def home():
    return render_template("index.html")


# ---------------- Users and auctions ----------------

@app.route("/api/users")
def users():
    sql = "SELECT UserID, UserName, City, Balance FROM Users ORDER BY UserID"
    return jsonify(ok=True, users=db.query(sql), sql=sql)


# used by the list of auctions and by the single auction page
AUCTION_SQL = """SELECT V.*, dbo.ufn_NextMinBid(V.AuctionID) AS NextMinBid,
       CASE WHEN V.EndTime > GETDATE()
            THEN DATEDIFF(SECOND, GETDATE(), V.EndTime) ELSE 0 END AS seconds_left
FROM vw_AuctionDetails V"""


@app.route("/api/auctions")
def auctions():
    sql = AUCTION_SQL + "\nORDER BY V.AuctionID"
    return jsonify(ok=True, auctions=db.query(sql), sql=sql)


@app.route("/api/auctions/<auction_id>")
def one_auction(auction_id):
    auction_id = check_number(auction_id, "auction_id")
    details_sql = AUCTION_SQL + "\nWHERE V.AuctionID = ?"
    history_sql = "SELECT * FROM ufn_BidHistory(?) ORDER BY BidID DESC"

    details = db.query(details_sql, auction_id)
    if len(details) == 0:
        raise ValueError("Auction not found.")
    history = db.query(history_sql, auction_id)

    shown_sql = (details_sql + ";\n" + history_sql + ";").replace("?", str(auction_id))
    return jsonify(ok=True, auction=details[0], bids=history, sql=shown_sql)


@app.route("/api/bid", methods=["POST"])
def place_bid():
    body = get_body()
    auction_id = check_number(body.get("auction_id"), "auction_id")
    user_id = check_number(body.get("user_id"), "user_id")
    amount = check_number(body.get("amount"), "amount")

    messages = db.execute("EXEC usp_PlaceBid @AuctionID = ?, @UserID = ?, @Amount = ?",
                          auction_id, user_id, amount)
    shown_sql = (f"EXEC usp_PlaceBid @AuctionID = {auction_id}, "
                 f"@UserID = {user_id}, @Amount = {amount};")
    return jsonify(ok=True, message=" ".join(messages), sql=shown_sql)


# ---------------- Triggers ----------------

LOG_SQL = """SELECT TOP (100) L.LogID, L.AuctionID, I.ItemName, L.UserID, U.UserName,
       L.ActionType, L.OldAmount, L.NewAmount, L.ChangedBy, L.ChangedAt
FROM BidLog L
LEFT JOIN Auctions A ON A.AuctionID = L.AuctionID
LEFT JOIN Items I    ON I.ItemID = A.ItemID
LEFT JOIN Users U    ON U.UserID = L.UserID"""


@app.route("/api/log")
def bid_log():
    sql = LOG_SQL + "\nORDER BY L.LogID DESC"
    return jsonify(ok=True, log=db.query(sql), sql=sql)


@app.route("/api/try-delete", methods=["POST"])
def try_delete():
    auction_id = check_number(get_body().get("auction_id"), "auction_id")
    check_auction(auction_id)

    # remember the last log number, so we can find the new rows
    last_log = db.query("SELECT COALESCE(MAX(LogID), 0) AS LastLog FROM BidLog")[0]["LastLog"]
    messages = db.execute("DELETE FROM Bids WHERE AuctionID = ?", auction_id)

    bids = db.query("SELECT * FROM ufn_BidHistory(?) ORDER BY BidID DESC", auction_id)
    new_log = db.query(LOG_SQL + """
WHERE L.LogID > ? AND L.AuctionID = ? AND L.ActionType = 'DELETE BLOCKED'
ORDER BY L.LogID DESC""", last_log, auction_id)

    return jsonify(ok=True, message=" ".join(messages), bids=bids, new_log=new_log,
                   sql=f"DELETE FROM Bids WHERE AuctionID = {auction_id};")


# ---------------- Bid battle (concurrency) ----------------

def battle_bid(connection, sql, params, name, start, results):
    # this function runs inside a thread: one thread = one user
    begin = time.perf_counter()
    try:
        rows, messages = db.run(connection.cursor(), sql, *params)
        accepted = True
        message = " ".join(messages)
    except pyodbc.Error as error:
        accepted = False
        message = db.clean_error(error)
    end = time.perf_counter()
    results[name] = {
        "accepted": accepted,
        "message": message,
        "start_ms": round((begin - start) * 1000),
        "end_ms": round((end - start) * 1000),
    }


def run_battle(procedure, ali_delay, sara_delay):
    sql = f"EXEC {procedure} @AuctionID = ?, @UserID = ?, @Amount = ?, @Delay = ?"
    ali_values = (BATTLE_AUCTION, 1, 1500, ali_delay)
    sara_values = (BATTLE_AUCTION, 2, 1200, sara_delay)
    results = {}

    # two separate connections = two separate SQL Server sessions
    ali_connection = db.connect()
    sara_connection = db.connect()
    try:
        start = time.perf_counter()
        ali = threading.Thread(target=battle_bid,
                               args=(ali_connection, sql, ali_values, "ali", start, results))
        sara = threading.Thread(target=battle_bid,
                                args=(sara_connection, sql, sara_values, "sara", start, results))
        ali.start()
        time.sleep(0.4)         # Sara clicks a little later
        sara.start()
        ali.join()              # wait until both have finished
        sara.join()
    finally:
        ali_connection.close()
        sara_connection.close()
    return results


@app.route("/api/battle", methods=["POST"])
def battle():
    mode = check_choice(get_body().get("mode"), ["unsafe", "safe"], "mode")
    if mode == "unsafe":
        procedure = "usp_PlaceBid_Unsafe"
        ali_delay = "00:00:02"
        sara_delay = "00:00:03"     # Sara writes last
    else:
        procedure = "usp_PlaceBid"
        ali_delay = "00:00:02"
        sara_delay = "00:00:00"     # Sara waits because of the lock

    with battle_lock:
        db.execute("EXEC usp_ResetBattle")
        results = run_battle(procedure, ali_delay, sara_delay)
        auction = db.query("SELECT CurrentBid, HighestBidder FROM vw_AuctionDetails "
                           "WHERE AuctionID = ?", BATTLE_AUCTION)[0]
        top_bids = db.query("SELECT TOP (1) Amount, UserName FROM ufn_BidHistory(?) "
                            "ORDER BY Amount DESC", BATTLE_AUCTION)

    real_highest = 0
    real_highest_user = None
    if len(top_bids) > 0:
        real_highest = top_bids[0]["Amount"]
        real_highest_user = top_bids[0]["UserName"]

    shown_sql = (
        "EXEC usp_ResetBattle;\n"
        f"-- Ali:  EXEC {procedure} @AuctionID = 10, @UserID = 1, @Amount = 1500, @Delay = '{ali_delay}';\n"
        f"-- Sara: EXEC {procedure} @AuctionID = 10, @UserID = 2, @Amount = 1200, @Delay = '{sara_delay}';")
    return jsonify(ok=True, mode=mode,
                   ali=results["ali"], sara=results["sara"],
                   auction_says=auction["CurrentBid"],
                   auction_says_user=auction["HighestBidder"],
                   real_highest=real_highest,
                   real_highest_user=real_highest_user,
                   lost_update=(auction["CurrentBid"] != real_highest),
                   sql=shown_sql)


# ---------------- Speed test (index) ----------------

INDEX_NAME = "IX_BidHistory_BidderNo"
SPEED_SQL = "SELECT BidderNo, AuctionNo, Amount FROM BidHistory WHERE BidderNo = ?"
INDEX_CHECK_SQL = """SELECT COUNT(*) AS Total FROM sys.indexes
WHERE name = 'IX_BidHistory_BidderNo' AND object_id = OBJECT_ID('BidHistory')"""


def index_exists():
    return db.query(INDEX_CHECK_SQL)[0]["Total"] == 1


@app.route("/api/speed/status")
def speed_status():
    total = db.query("SELECT COUNT(*) AS Total FROM BidHistory")[0]["Total"]
    return jsonify(ok=True, index_exists=index_exists(), index_name=INDEX_NAME,
                   total_rows=total, sql=INDEX_CHECK_SQL)


def find_plan_operator(cursor, bidder_no):
    # STATISTICS PROFILE adds the plan as extra rows after the result
    cursor.execute("SET STATISTICS PROFILE ON")
    rows, messages = db.run(cursor, SPEED_SQL, bidder_no)
    cursor.execute("SET STATISTICS PROFILE OFF")
    for row in rows:
        operator = row.get("PhysicalOp")
        if operator and ("Scan" in operator or "Seek" in operator):
            return operator
    return "Unknown"


@app.route("/api/speed/run", methods=["POST"])
def speed_run():
    bidder_no = check_number(get_body().get("bidder_no"), "bidder_no")
    connection = db.connect()
    try:
        cursor = connection.cursor()
        operator = find_plan_operator(cursor, bidder_no)

        cursor.execute("SET STATISTICS IO ON")
        start = time.perf_counter()
        rows, messages = db.run(cursor, SPEED_SQL, bidder_no)
        time_ms = round((time.perf_counter() - start) * 1000, 2)
    finally:
        connection.close()

    # message: "Table 'BidHistory'. Scan count 1, logical reads 2, ..."
    found = re.search(r"logical reads (\d+)", " ".join(messages))
    logical_reads = int(found.group(1)) if found else None

    return jsonify(ok=True, bidder_no=bidder_no, logical_reads=logical_reads,
                   time_ms=time_ms, row_count=len(rows), operator=operator,
                   index_exists=index_exists(),
                   sql="SET STATISTICS IO ON;\n" + SPEED_SQL.replace("?", str(bidder_no)) + ";")


@app.route("/api/speed/index", methods=["POST"])
def speed_index():
    action = check_choice(get_body().get("action"), ["create", "drop"], "action")
    if action == "create":
        sql = ("CREATE NONCLUSTERED INDEX IX_BidHistory_BidderNo\n"
               "ON BidHistory (BidderNo)\n"
               "INCLUDE (AuctionNo, Amount);")
    else:
        sql = "DROP INDEX IX_BidHistory_BidderNo ON BidHistory;"
    db.execute(sql)
    return jsonify(ok=True, action=action, index_exists=index_exists(), sql=sql)


# ---------------- Security ----------------

# These commands have no user input inside, so they are fixed text
LOGIN_SQL = {
    "bidder": "EXECUTE AS USER = 'BidderUser'",
    "auditor": "EXECUTE AS USER = 'AuditorUser'",
}
ACTION_SQL = {
    "view_live": "SELECT TOP (5) AuctionID, ItemName, CurrentBid FROM vw_LiveAuctions",
    "place_bid": "EXEC usp_PlaceBid @AuctionID = ?, @UserID = ?, @Amount = ?",
    "read_users": "SELECT TOP (5) UserID, UserName, Balance FROM Users",
    "read_log": "SELECT TOP (5) LogID, AuctionID, ActionType, NewAmount FROM BidLog ORDER BY LogID DESC",
    "delete_bids": "DELETE FROM Bids",
}


def find_test_bid():
    # a bid that follows every rule, so only the permission is tested
    rows = db.query("""SELECT TOP (1) V.AuctionID, U.UserID,
       dbo.ufn_NextMinBid(V.AuctionID) AS Amount
FROM vw_LiveAuctions V
JOIN Users U ON U.UserName <> V.Seller
WHERE U.Balance >= dbo.ufn_NextMinBid(V.AuctionID)
ORDER BY V.AuctionID DESC, U.UserID""")
    if len(rows) == 0:
        raise ValueError("There is no live auction to test. Please reset the demo.")
    return rows[0]["AuctionID"], rows[0]["UserID"], rows[0]["Amount"]


@app.route("/api/security", methods=["POST"])
def security():
    body = get_body()
    role = check_choice(body.get("role"), list(LOGIN_SQL), "role")
    action = check_choice(body.get("action"), list(ACTION_SQL), "action")
    params = ()
    if action == "place_bid":
        params = find_test_bid()

    rows = []
    connection = db.connect(autocommit=False)   # so we can roll back at the end
    try:
        cursor = connection.cursor()
        cursor.execute(LOGIN_SQL[role])
        try:
            rows, messages = db.run(cursor, ACTION_SQL[action], *params)
            allowed = True
            message = " ".join(messages) or "Allowed."
        except pyodbc.Error as error:
            if not db.is_permission_error(error):
                raise                           # a different problem
            allowed = False
            message = db.clean_error(error)
        finally:
            connection.rollback()               # cancel any change
            cursor.execute("REVERT")            # become admin again
    finally:
        connection.close()

    shown_sql = ACTION_SQL[action]
    for value in params:
        shown_sql = shown_sql.replace("?", str(value), 1)
    return jsonify(ok=True, role=role, action=action, allowed=allowed,
                   message=message, rows=rows,
                   sql=LOGIN_SQL[role] + ";\n" + shown_sql + ";\nREVERT;")


# ---------------- Distributed database ----------------

@app.route("/api/sites")
def sites():
    lahore_sql = "SELECT * FROM BidWar_Lahore.dbo.Users_Lahore ORDER BY UserID"
    karachi_sql = "SELECT * FROM BidWar_Karachi.dbo.Users_Karachi ORDER BY UserID"
    all_sql = "SELECT * FROM vw_AllSites ORDER BY UserID"
    counts_sql = """SELECT (SELECT COUNT(*) FROM Categories) AS main_site,
       (SELECT COUNT(*) FROM BidWar_Lahore.dbo.Categories) AS lahore_full,
       (SELECT COUNT(*) FROM BidWar_Karachi.dbo.Categories) AS karachi_full,
       (SELECT COUNT(*) FROM BidWar_Karachi.dbo.Main_Categories) AS karachi_partial"""
    # both checks are correct when they return NO rows
    complete_sql = "SELECT UserID FROM Users EXCEPT SELECT UserID FROM vw_AllSites"
    disjoint_sql = ("SELECT UserID FROM BidWar_Lahore.dbo.Users_Lahore "
                    "INTERSECT SELECT UserID FROM BidWar_Karachi.dbo.Users_Karachi")

    missing = db.query(complete_sql)
    repeated = db.query(disjoint_sql)
    all_queries = [lahore_sql, karachi_sql, all_sql, counts_sql, complete_sql, disjoint_sql]
    return jsonify(ok=True,
                   lahore=db.query(lahore_sql),
                   karachi=db.query(karachi_sql),
                   all_sites=db.query(all_sql),
                   categories=db.query(counts_sql)[0],
                   completeness={"passed": len(missing) == 0, "rows": missing},
                   disjointness={"passed": len(repeated) == 0, "rows": repeated},
                   sql=";\n".join(all_queries) + ";")


# ---------------- Cursor demo and reset ----------------

@app.route("/api/end-now", methods=["POST"])
def end_now():
    auction_id = check_number(get_body().get("auction_id"), "auction_id")
    if check_auction(auction_id)["Status"] != "Live":
        raise ValueError("This auction is already closed.")
    db.execute("UPDATE Auctions SET EndTime = DATEADD(MINUTE, -1, GETDATE()) "
               "WHERE AuctionID = ?", auction_id)
    return jsonify(ok=True, message="The time of this auction is over.",
                   sql="UPDATE Auctions SET EndTime = DATEADD(MINUTE, -1, GETDATE()) "
                       f"WHERE AuctionID = {auction_id};")


@app.route("/api/close-expired", methods=["POST"])
def close_expired():
    messages = db.execute("EXEC usp_CloseExpiredAuctions")
    return jsonify(ok=True, messages=messages, sql="EXEC usp_CloseExpiredAuctions;")


@app.route("/api/reset", methods=["POST"])
def reset():
    with battle_lock:           # do not reset in the middle of a battle
        db.execute("EXEC usp_ResetDemo")
    return jsonify(ok=True, message="Demo data is back.", sql="EXEC usp_ResetDemo;")


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False, threaded=True)
