# db.py : connection to SQL Server and small helper functions
import re
import datetime
import pyodbc

# Pooling reuses old connections. We turn it off, because a reused
# connection could still have the settings (or the user) of the last request.
pyodbc.pooling = False

CONNECTION_TEXT = (
    "DRIVER={ODBC Driver 17 for SQL Server};"
    "SERVER=localhost\\SQLDEV;"
    "DATABASE=BidWarDB;"
    "Trusted_Connection=yes;"
)


def connect(autocommit=True):
    # autocommit=True : our procedures do their own BEGIN / COMMIT
    connection = pyodbc.connect(CONNECTION_TEXT, autocommit=autocommit, timeout=5)
    connection.timeout = 30     # stop a query after 30 seconds
    return connection


def clean_text(text):
    # "[42000] [Microsoft][...][SQL Server]Your bid is too low. (50005) ..."
    # becomes "Your bid is too low."
    parts = text.split("[SQL Server]")
    if len(parts) > 1:
        text = parts[1]
    else:
        text = re.sub(r"\[[^\]]*\]", "", text)
    text = re.split(r" \(-?\d+\)", text)[0]
    return text.strip()


def clean_error(error):
    # the last value inside a pyodbc error is the full message
    return clean_text(str(error.args[-1]))


def is_permission_error(error):
    # 229 is the SQL Server error number for "permission was denied"
    return "(229)" in str(error.args[-1])


def clean_value(value):
    # JSON has no date type, so we send dates as text
    if isinstance(value, datetime.datetime):
        return value.isoformat(timespec="seconds")
    return value


def read_rows(cursor):
    # change each row into a dictionary: {"UserID": 1, "UserName": "Ali"}
    names = [column[0] for column in cursor.description]
    rows = []
    for row in cursor.fetchall():
        values = [clean_value(value) for value in row]
        rows.append(dict(zip(names, values)))
    return rows


def run(cursor, sql, *params):
    # Run one command and read EVERYTHING it sends back.
    # An error that comes after a PRINT is only seen when we call nextset().
    cursor.execute(sql, *params)
    rows = []
    messages = []
    while True:
        if cursor.description:
            rows = rows + read_rows(cursor)
        for message in cursor.messages:
            messages.append(clean_text(message[1]))
        if not cursor.nextset():
            break
    return rows, messages


def query(sql, *params):
    # open a connection, run a SELECT, close the connection
    connection = connect()
    try:
        rows, messages = run(connection.cursor(), sql, *params)
        return rows
    finally:
        connection.close()


def execute(sql, *params):
    # the same, but for commands: returns the PRINT messages
    connection = connect()
    try:
        rows, messages = run(connection.cursor(), sql, *params)
        return messages
    finally:
        connection.close()
