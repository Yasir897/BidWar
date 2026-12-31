/* File 11D : Non-repeatable read - SESSION 1 (Labs 9, 10)
   Run this first, then run Session 2 within 5 seconds. */
USE BidWarDB;
GO
UPDATE Auctions SET MinStep = 1000 WHERE AuctionID = 7;
GO
-- EXPECTED: the two SELECTs show different values (1000, then 2000).
-- FIX: change READ COMMITTED to REPEATABLE READ and run both sessions again.
--      Session 2 must then wait, and both SELECTs show 1000.
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
BEGIN TRANSACTION;
SELECT MinStep AS FirstRead FROM Auctions WHERE AuctionID = 7;
WAITFOR DELAY '00:00:10';
SELECT MinStep AS SecondRead FROM Auctions WHERE AuctionID = 7;
COMMIT TRANSACTION;
GO
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
GO
