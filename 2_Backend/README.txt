BidWar: Live Auction Engine - Backend (Flask + pyodbc)

BEFORE YOU START
1. SQL Server (localhost\SQLDEV) must be running, with Windows login.
2. Run the files of 1_Database once: 01, 02, 04 to 09, 13, 14 and 16.
3. Install "ODBC Driver 17 for SQL Server".

HOW TO RUN
1. Open a terminal in the folder 2_Backend.
2. pip install -r requirements.txt
3. python app.py
4. Open http://127.0.0.1:5000 in the browser. Press Ctrl + C to stop.

HOW TO TEST
   python test_api.py
   (No server is needed. It takes about 20 seconds.
    WARNING: it resets the demo data at the start and at the end.)

FILES
   db.py        connection to SQL Server and small helpers
   app.py       all routes (addresses) of the website
   test_api.py  tests every route, also with wrong input

If the server name is different, change CONNECTION_TEXT in db.py.
