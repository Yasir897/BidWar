/* File 11B : Lost update fixed - SESSION 1 (Labs 9, 10)
   Run this first, then run Session 2 within 5 seconds. */
USE BidWarDB;
GO
EXEC usp_ResetBattle;
GO
-- The safe procedure locks the auction row with UPDLOCK for 10 seconds.
EXEC usp_PlaceBid @AuctionID = 10, @UserID = 1, @Amount = 1500, @Delay = '00:00:10';
GO
