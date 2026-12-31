/* ============================================================
   File 06 : Stored procedures                (Labs 4, 5, 9, 10)
   Topics  : parameters, OUTPUT, IF...ELSE, TRY...CATCH,
             THROW, transaction, UPDLOCK
   ============================================================ */
USE BidWarDB;
GO

-- 1. Simple procedure with OUTPUT parameters
CREATE OR ALTER PROCEDURE usp_AuctionStats
    @AuctionID  INT,
    @TotalBids  INT OUTPUT,
    @HighestBid INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT @TotalBids = COUNT(*), @HighestBid = COALESCE(MAX(Amount), 0)
    FROM Bids
    WHERE AuctionID = @AuctionID;
END;
GO
DECLARE @Total INT, @Highest INT;
EXEC usp_AuctionStats @AuctionID = 3, @TotalBids = @Total OUTPUT, @HighestBid = @Highest OUTPUT;
SELECT @Total AS TotalBids, @Highest AS HighestBid;
GO

/* 2. THE MAIN PROCEDURE: place a bid safely.
      UPDLOCK locks the auction row while we read it. A second bidder
      must wait until we COMMIT, and then reads the NEW price.
      @Delay is only for the two-user demo. Normally it is zero.      */
CREATE OR ALTER PROCEDURE usp_PlaceBid
    @AuctionID INT,
    @UserID    INT,
    @Amount    INT,
    @Delay     CHAR(8) = '00:00:00'
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Status VARCHAR(10), @EndTime DATETIME, @SellerID INT, @Balance INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        -- Step 1: read the auction and lock its row
        SELECT @Status = Status, @EndTime = EndTime
        FROM Auctions WITH (UPDLOCK)
        WHERE AuctionID = @AuctionID;

        SELECT @SellerID = I.SellerID
        FROM Auctions A
        JOIN Items I ON I.ItemID = A.ItemID
        WHERE A.AuctionID = @AuctionID;

        SELECT @Balance = Balance FROM Users WHERE UserID = @UserID;

        -- Step 2: check the rules
        IF @Status IS NULL
            THROW 50001, 'Auction not found.', 1;
        IF @Balance IS NULL
            THROW 50002, 'User not found.', 1;
        IF @Status <> 'Live' OR @EndTime <= GETDATE()
            THROW 50003, 'This auction has ended.', 1;
        IF @UserID = @SellerID
            THROW 50004, 'You cannot bid on your own item.', 1;
        IF @Amount IS NULL OR @Amount < dbo.ufn_NextMinBid(@AuctionID)
            THROW 50005, 'Your bid is too low.', 1;
        IF @Balance < @Amount
            THROW 50006, 'You do not have enough balance.', 1;

        WAITFOR DELAY @Delay;

        -- Step 3: save the bid and the new price together
        INSERT INTO Bids (AuctionID, UserID, Amount)
        VALUES (@AuctionID, @UserID, @Amount);

        UPDATE Auctions
        SET CurrentBid = @Amount, HighestBidderID = @UserID
        WHERE AuctionID = @AuctionID;

        COMMIT TRANSACTION;
        PRINT 'Bid accepted.';
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;      -- send the error message to the caller
    END CATCH
END;
GO

/* 3. WRONG VERSION, only for the demo.
      It has no lock and no transaction. Two users can read the same old
      price, and the last one overwrites the other: a LOST UPDATE.     */
CREATE OR ALTER PROCEDURE usp_PlaceBid_Unsafe
    @AuctionID INT,
    @UserID    INT,
    @Amount    INT,
    @Delay     CHAR(8) = '00:00:00'
AS
BEGIN
    SET NOCOUNT ON;

    IF @Amount < dbo.ufn_NextMinBid(@AuctionID)
        THROW 50005, 'Your bid is too low.', 1;

    WAITFOR DELAY @Delay;      -- another user can change the price here!

    INSERT INTO Bids (AuctionID, UserID, Amount)
    VALUES (@AuctionID, @UserID, @Amount);

    UPDATE Auctions
    SET CurrentBid = @Amount, HighestBidderID = @UserID
    WHERE AuctionID = @AuctionID;

    PRINT 'Bid accepted (unsafe).';
END;
GO

/* 4. Close one auction: the winner pays the seller.
      Taking money, giving money and changing the status
      must all happen together, so we use one transaction.            */
CREATE OR ALTER PROCEDURE usp_CloseAuction
    @AuctionID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Status VARCHAR(10), @Price INT, @WinnerID INT, @SellerID INT, @Balance INT,
            @EndTime DATETIME, @LockedUsers INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        SELECT @Status = Status, @EndTime = EndTime, @Price = CurrentBid, @WinnerID = HighestBidderID
        FROM Auctions WITH (UPDLOCK)
        WHERE AuctionID = @AuctionID;

        SELECT @SellerID = I.SellerID
        FROM Auctions A
        JOIN Items I ON I.ItemID = A.ItemID
        WHERE A.AuctionID = @AuctionID;

        IF @Status IS NULL
            THROW 50001, 'Auction not found.', 1;
        IF @Status <> 'Live'
            THROW 50007, 'This auction is already closed.', 1;
        IF @EndTime > GETDATE()
            THROW 50008, 'This auction is still running.', 1;

        -- Lock the winner and the seller together, before any change.
        -- This helps to avoid a deadlock with another closing auction.
        SELECT @LockedUsers = COUNT(*)
        FROM Users WITH (UPDLOCK)
        WHERE UserID IN (@WinnerID, @SellerID);

        SELECT @Balance = Balance FROM Users WHERE UserID = @WinnerID;

        IF @WinnerID IS NULL OR @Balance < @Price
        BEGIN
            UPDATE Auctions SET Status = 'Unsold' WHERE AuctionID = @AuctionID;
            PRINT 'Auction closed: not sold.';
        END
        ELSE
        BEGIN
            UPDATE Users SET Balance = Balance - @Price WHERE UserID = @WinnerID;
            UPDATE Users SET Balance = Balance + @Price WHERE UserID = @SellerID;
            UPDATE Auctions SET Status = 'Sold' WHERE AuctionID = @AuctionID;
            PRINT 'Auction closed: item sold.';
        END;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- 5. Test: a good bid, then a bid that is too low.
--    Running this file a second time? First run: EXEC usp_ResetDemo;
EXEC usp_PlaceBid @AuctionID = 6, @UserID = 1, @Amount = 25000;
GO
BEGIN TRY
    EXEC usp_PlaceBid @AuctionID = 6, @UserID = 2, @Amount = 25100;
END TRY
BEGIN CATCH
    PRINT 'Bid rejected: ' + ERROR_MESSAGE();
END CATCH;
GO
SELECT AuctionID, CurrentBid, HighestBidderID FROM Auctions WHERE AuctionID = 6;
GO
