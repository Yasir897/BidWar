/* ============================================================
   File 13 : Performance and indexes            (Labs 7, 12)
   Topics  : STATISTICS IO, STATISTICS TIME, scan and seek,
             non-clustered index, covering index
   Before you run: press Ctrl + M to see the actual execution plan.
   Then compare "logical reads" in the Messages tab.
   ============================================================ */
USE BidWarDB;
GO

-- 1. A big table: 100,000 old bids of 5,000 bidders
DROP TABLE IF EXISTS BidHistory;
GO
CREATE TABLE BidHistory
(
    HistoryID INT      NOT NULL,
    BidderNo  INT      NOT NULL,
    AuctionNo INT      NOT NULL,
    Amount    INT      NOT NULL,
    BidDate   DATE     NOT NULL,
    CONSTRAINT PK_BidHistory PRIMARY KEY (HistoryID)
);
GO
WITH Numbers AS
(
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM Numbers WHERE n < 100000
)
INSERT INTO BidHistory (HistoryID, BidderNo, AuctionNo, Amount, BidDate)
SELECT n,
       (n % 5000) + 1,
       (n % 200) + 1,
       ((n % 90) + 10) * 100,
       DATEADD(DAY, n % 365, '20260101')
FROM Numbers
OPTION (MAXRECURSION 0);   -- allow more than 100 levels
GO
SELECT COUNT(*) AS TotalRows FROM BidHistory;
GO

-- 2. BEFORE the index: SQL Server reads the whole table (Clustered Index Scan)
SET STATISTICS IO ON;
SET STATISTICS TIME ON;
GO
SELECT BidderNo, AuctionNo, Amount FROM BidHistory WHERE BidderNo = 777;
GO

SET STATISTICS IO OFF;
SET STATISTICS TIME OFF;
GO

-- 3. Create a non-clustered index. INCLUDE makes it a covering index,
--    so SQL Server does not need a Key Lookup.
CREATE NONCLUSTERED INDEX IX_BidHistory_BidderNo
ON BidHistory (BidderNo)
INCLUDE (AuctionNo, Amount);
GO

SET STATISTICS IO ON;
SET STATISTICS TIME ON;
GO

-- 4. AFTER the index: the same query now uses an Index Seek
SELECT BidderNo, AuctionNo, Amount FROM BidHistory WHERE BidderNo = 777;
GO

-- 5. Same answer, bad writing: the calculation on the column stops the seek
SELECT BidderNo, AuctionNo, Amount FROM BidHistory WHERE BidderNo + 0 = 777;
GO
SET STATISTICS IO OFF;
SET STATISTICS TIME OFF;
GO

-- 6. Health check of the database
DBCC CHECKDB ('BidWarDB') WITH NO_INFOMSGS;
GO
