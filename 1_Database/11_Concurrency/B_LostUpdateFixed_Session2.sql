/* File 11B : Lost update fixed - SESSION 2 (Labs 9, 10)
   Run this within 5 seconds of Session 1. */
USE BidWarDB;
GO
-- Sara must WAIT for Ali. Then she reads the new price 1500, so 1200 is rejected.
BEGIN TRY
    EXEC usp_PlaceBid @AuctionID = 10, @UserID = 2, @Amount = 1200;
END TRY
BEGIN CATCH
    PRINT 'Bid rejected: ' + ERROR_MESSAGE();
END CATCH;

-- EXPECTED: both columns show 1500. Nothing was lost.
SELECT A.CurrentBid AS AuctionSays,
       (SELECT MAX(Amount) FROM Bids WHERE AuctionID = 10) AS RealHighestBid
FROM Auctions A
WHERE A.AuctionID = 10;
GO
