/* ============================================================
   File 05 : User-defined functions                (Lab 4)
   Topics  : scalar function, table-valued function, IF...ELSE
   ============================================================ */
USE BidWarDB;
GO

-- 1. Scalar function: the smallest amount the next bidder can offer
CREATE OR ALTER FUNCTION ufn_NextMinBid (@AuctionID INT)
RETURNS INT
AS
BEGIN
    DECLARE @Start INT, @Step INT, @Current INT, @Result INT;

    SELECT @Start = StartPrice, @Step = MinStep, @Current = CurrentBid
    FROM Auctions
    WHERE AuctionID = @AuctionID;

    IF @Current = 0
        SET @Result = @Start;            -- first bid
    ELSE
        SET @Result = @Current + @Step;  -- must beat the current bid

    RETURN @Result;                      -- NULL if the auction does not exist
END;
GO
SELECT AuctionID, CurrentBid, dbo.ufn_NextMinBid(AuctionID) AS NextMinimumBid
FROM Auctions;
GO

-- 2. Table-valued function: all bids of one auction
CREATE OR ALTER FUNCTION ufn_BidHistory (@AuctionID INT)
RETURNS TABLE
AS
RETURN
(
    SELECT B.BidID, U.UserName, U.City, B.Amount, B.BidTime
    FROM Bids B
    JOIN Users U ON U.UserID = B.UserID
    WHERE B.AuctionID = @AuctionID
);
GO
SELECT * FROM ufn_BidHistory(3) ORDER BY BidID DESC;
GO
