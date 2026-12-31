/* File 11A : Lost update - SESSION 2 (Labs 9, 10)
   Run this within 5 seconds of Session 1. */
USE BidWarDB;
GO
-- Sara bids only 1200. She also read the old price, so her bid is accepted.
EXEC usp_PlaceBid_Unsafe @AuctionID = 10, @UserID = 2, @Amount = 1200, @Delay = '00:00:15';

-- EXPECTED: highest bid is 1500, but the auction says 1200. Ali's bid was LOST.
SELECT A.CurrentBid AS AuctionSays,
       (SELECT MAX(Amount) FROM Bids WHERE AuctionID = 10) AS RealHighestBid
FROM Auctions A
WHERE A.AuctionID = 10;
GO
