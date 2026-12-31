/* File 11D : Non-repeatable read - SESSION 2 (Labs 9, 10)
   Run this within 5 seconds of Session 1. */
USE BidWarDB;
GO
UPDATE Auctions SET MinStep = 2000 WHERE AuctionID = 7;
PRINT 'Session 2 changed the value.';

-- Put the original value back after Session 1 has finished
WAITFOR DELAY '00:00:12';
UPDATE Auctions SET MinStep = 1000 WHERE AuctionID = 7;
GO
