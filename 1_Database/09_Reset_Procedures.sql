/* ============================================================
   File 09 : Reset procedures
   These put the original demo data back, so a demo can be
   repeated as many times as needed.
   IMPORTANT: auctions end 3 to 30 hours after a reset.
   On the day of the viva, first run:  EXEC usp_ResetDemo;
   ============================================================ */
USE BidWarDB;
GO

-- 1. Clean only the Mystery Box (auction 10), used in the Bid Battle
CREATE OR ALTER PROCEDURE usp_ResetBattle
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;       -- any error cancels the whole reset
    BEGIN TRANSACTION;

    -- Lock Auctions first, the same order as usp_PlaceBid (avoids a deadlock)
    UPDATE Auctions
    SET CurrentBid = 0, HighestBidderID = NULL, Status = 'Live',
        EndTime = DATEADD(HOUR, 30, GETDATE())
    WHERE AuctionID = 10;

    DISABLE TRIGGER trg_StopBidDelete ON Bids;
    DELETE FROM Bids WHERE AuctionID = 10;
    ENABLE TRIGGER trg_StopBidDelete ON Bids;

    COMMIT TRANSACTION;
END;
GO

-- 2. Put all demo data back
CREATE OR ALTER PROCEDURE usp_ResetDemo
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;       -- any error cancels the whole reset
    BEGIN TRANSACTION;

    -- Lock Auctions first, the same order as usp_PlaceBid (avoids a deadlock)
    UPDATE Auctions
    SET CurrentBid = 0, HighestBidderID = NULL, Status = 'Live',
        EndTime = DATEADD(HOUR, AuctionID * 3, GETDATE());

    DISABLE TRIGGER trg_StopBidDelete ON Bids;
    DELETE FROM Bids;
    ENABLE TRIGGER trg_StopBidDelete ON Bids;

    UPDATE Users SET Balance = 500000;
    UPDATE Auctions SET MinStep = 1000 WHERE AuctionID = 7;   -- changed in File 11 D
    DELETE FROM Items WHERE ItemID = 99;                      -- added in File 11 E
    DELETE FROM BidLog;

    -- the same bids as File 02, now placed with our own procedure
    EXEC usp_PlaceBid 1, 3, 90000;
    EXEC usp_PlaceBid 1, 5, 95000;
    EXEC usp_PlaceBid 1, 3, 101000;
    EXEC usp_PlaceBid 2, 4, 120000;
    EXEC usp_PlaceBid 2, 6, 126000;
    EXEC usp_PlaceBid 3, 2, 80000;
    EXEC usp_PlaceBid 3, 7, 83000;
    EXEC usp_PlaceBid 3, 2, 86000;
    EXEC usp_PlaceBid 3, 8, 90000;
    EXEC usp_PlaceBid 4, 5, 5000;
    EXEC usp_PlaceBid 4, 1, 6500;
    EXEC usp_PlaceBid 5, 6, 8000;
    EXEC usp_PlaceBid 7, 1, 40000;
    EXEC usp_PlaceBid 7, 3, 45000;
    EXEC usp_PlaceBid 9, 7, 30000;
    EXEC usp_PlaceBid 9, 4, 33000;

    COMMIT TRANSACTION;
END;
GO
EXEC usp_ResetDemo;
SELECT AuctionID, ItemName, CurrentBid, HighestBidder, TotalBids, Status
FROM vw_AuctionDetails
ORDER BY AuctionID;
GO
