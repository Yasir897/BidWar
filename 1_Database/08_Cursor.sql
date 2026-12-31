/* ============================================================
   File 08 : Cursor                                (Lab 5)
   Topics  : DECLARE, OPEN, FETCH, WHILE, CLOSE, DEALLOCATE
   Why a cursor? Each finished auction must call usp_CloseAuction,
   and a procedure can only be called for one auction at a time.
   ============================================================ */
USE BidWarDB;
GO
CREATE OR ALTER PROCEDURE usp_CloseExpiredAuctions
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @AuctionID INT;

    DECLARE auction_cursor CURSOR LOCAL STATIC FOR
        SELECT AuctionID FROM Auctions
        WHERE Status = 'Live' AND EndTime <= GETDATE()
        ORDER BY AuctionID;

    OPEN auction_cursor;
    FETCH NEXT FROM auction_cursor INTO @AuctionID;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        PRINT 'Closing auction ' + CAST(@AuctionID AS VARCHAR(10));
        BEGIN TRY
            EXEC usp_CloseAuction @AuctionID;
        END TRY
        BEGIN CATCH
            PRINT 'Skipped: ' + ERROR_MESSAGE();   -- continue with the next one
        END CATCH;
        FETCH NEXT FROM auction_cursor INTO @AuctionID;
    END;

    CLOSE auction_cursor;
    DEALLOCATE auction_cursor;
END;
GO

-- Test: end two auctions now, then close them with the cursor.
-- Running this file a second time? First run: EXEC usp_ResetDemo;
-- Auction 5 has a winner (Sold). Auction 10 has no bid (Unsold).
SELECT UserID, UserName, Balance FROM Users WHERE UserID IN (4, 6);

UPDATE Auctions SET EndTime = DATEADD(MINUTE, -1, GETDATE()) WHERE AuctionID IN (5, 10);
EXEC usp_CloseExpiredAuctions;

SELECT AuctionID, CurrentBid, HighestBidderID, Status FROM Auctions WHERE AuctionID IN (5, 10);
SELECT UserID, UserName, Balance FROM Users WHERE UserID IN (4, 6);  -- Rs. 8,000 moved
GO
