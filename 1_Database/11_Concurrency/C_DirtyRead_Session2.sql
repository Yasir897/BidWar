/* File 11C : Dirty read - SESSION 2 (Labs 9, 10)
   Run this within 5 seconds of Session 1. */
USE BidWarDB;
GO
-- EXPECTED: 999999. This is a dirty read (data that is not committed).
SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;
SELECT CurrentBid AS DirtyPrice FROM Auctions WHERE AuctionID = 1;

-- EXPECTED: it waits for Session 1, then shows the real price.
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
SELECT CurrentBid AS RealPrice FROM Auctions WHERE AuctionID = 1;
GO
