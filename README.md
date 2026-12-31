# BidWar: Live Auction Engine

An Advanced Database Management Systems lab project. Its focus is **transactions and concurrency control**: when two people bid on the same item at the same moment, the data must stay correct.

![Live Auctions](4_Screenshots/01_Live_Auctions.png)

## The main idea

Two real SQL Server sessions bid on one item at the same time.

| | Ali bids 1,500 | Sara bids 1,200 | Auction shows |
|---|---|---|---|
| **Without a lock** | saved | saved | 1,200, a lost update |
| **With `UPDLOCK`** | saved | rejected, bid too low | 1,500, correct |

![Bid Battle](4_Screenshots/05_Bid_Battle.png)

## Pages

| Page | Database topic |
|---|---|
| Live Auctions | Views, joins, functions, procedures, transactions, cursor |
| Bid Battle | Lost update, locks |
| Audit Log | Triggers |
| Speed Test | Indexes, logical reads |
| Security | Roles, GRANT and DENY |
| City Sites | Fragmentation, replication |

Every page has a **Show SQL** button that shows the SQL behind it. Dirty read, non-repeatable read, phantom read, deadlock, and backup and restore are in `1_Database`.

## Built with

SQL Server 2022, Python (Flask, pyodbc), HTML, CSS, JavaScript and GSAP.

## How to run (Windows)

1. Install SQL Server 2022 Developer with the instance name `SQLDEV`, Python 3, and ODBC Driver 17 for SQL Server. For another server name, change `CONNECTION_TEXT` in `2_Backend/db.py` and the server name in `START_BIDWAR.bat`.
2. In SSMS, run these files from `1_Database` in order: 01, 02, 04 to 09, 13, 14 and 16.
3. Install the Python packages: `pip install -r 2_Backend/requirements.txt`
4. Double click `START_BIDWAR.bat`, then open http://127.0.0.1:5000

To put the demo data back, open **Show SQL** and press **Reset demo**.

This is a local demo with no login, so do not put it on a public server.

## Folders

| Folder | Contents |
|---|---|
| `1_Database` | SQL files by topic, and two-session demos in `11_Concurrency` |
| `2_Backend` | Flask app and its tests |
| `3_Frontend` | Website |
| `4_Screenshots` | Pictures of every page |

Item photos are from [Unsplash](https://unsplash.com).
