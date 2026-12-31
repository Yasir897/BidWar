/* ============================================================
   File 07 : Triggers                              (Lab 5)
   Topics  : AFTER INSERT, AFTER UPDATE, INSTEAD OF DELETE,
             inserted and deleted tables, audit log
   ============================================================ */
USE BidWarDB;
GO

-- 1. AFTER INSERT: write every new bid in the log
CREATE OR ALTER TRIGGER trg_LogNewBid
ON Bids
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO BidLog (AuctionID, UserID, ActionType, NewAmount)
    SELECT AuctionID, UserID, 'NEW BID', Amount
    FROM inserted;
END;
GO

-- 2. AFTER UPDATE: write the old price and the new price
CREATE OR ALTER TRIGGER trg_LogPriceChange
ON Auctions
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO BidLog (AuctionID, UserID, ActionType, OldAmount, NewAmount)
    SELECT i.AuctionID, i.HighestBidderID, 'PRICE CHANGE', d.CurrentBid, i.CurrentBid
    FROM inserted i
    JOIN deleted d ON d.AuctionID = i.AuctionID
    WHERE i.CurrentBid <> d.CurrentBid;
END;
GO

-- 3. INSTEAD OF DELETE: nobody can delete a bid
CREATE OR ALTER TRIGGER trg_StopBidDelete
ON Bids
INSTEAD OF DELETE
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO BidLog (AuctionID, UserID, ActionType, OldAmount)
    SELECT AuctionID, UserID, 'DELETE BLOCKED', Amount
    FROM deleted;
    PRINT 'Bids cannot be deleted.';
END;
GO

-- 4. Test all three triggers.
--    Running this file a second time? First run: EXEC usp_ResetDemo;
EXEC usp_PlaceBid @AuctionID = 8, @UserID = 2, @Amount = 15000;
DELETE FROM Bids WHERE AuctionID = 8;

SELECT * FROM Bids WHERE AuctionID = 8;    -- the bid is still here
SELECT * FROM BidLog ORDER BY LogID;       -- NEW BID, PRICE CHANGE, DELETE BLOCKED
GO
