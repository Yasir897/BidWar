/* File 11A : Lost update - SESSION 1 (Labs 9, 10)
   Run this first, then run Session 2 within 5 seconds. */
USE BidWarDB;
GO
EXEC usp_ResetBattle;
GO
-- Ali bids 1500. The unsafe procedure reads the price, then waits 10 seconds.
EXEC usp_PlaceBid_Unsafe @AuctionID = 10, @UserID = 1, @Amount = 1500, @Delay = '00:00:10';
GO
