/* ============================================================
   File 10 : Transactions                     (Labs 5, 9, 10)
   Topics  : COMMIT, ROLLBACK, SAVE TRANSACTION, TRY...CATCH,
             @@TRANCOUNT
   ============================================================ */
USE BidWarDB;
GO
EXEC usp_ResetDemo;
GO

-- 1. COMMIT: Ali sends Rs. 5,000 to Sara. Both updates are saved.
BEGIN TRANSACTION;
UPDATE Users SET Balance = Balance - 5000 WHERE UserID = 1;
UPDATE Users SET Balance = Balance + 5000 WHERE UserID = 2;
COMMIT TRANSACTION;
SELECT UserName, Balance FROM Users WHERE UserID IN (1, 2);   -- 495000 and 505000
GO

-- 2. ROLLBACK: someone forgot WHERE, so we cancel the mistake
BEGIN TRANSACTION;
UPDATE Users SET Balance = 0;
SELECT UserName, Balance FROM Users WHERE UserID IN (1, 2);   -- both 0
ROLLBACK TRANSACTION;
SELECT UserName, Balance FROM Users WHERE UserID IN (1, 2);   -- 495000 and 505000 again
GO

-- 3. SAVEPOINT: keep the first change, cancel only the second
BEGIN TRANSACTION;
UPDATE Users SET Balance = Balance + 1000 WHERE UserID = 3;
SAVE TRANSACTION FirstDone;
UPDATE Users SET Balance = Balance + 1000 WHERE UserID = 4;
ROLLBACK TRANSACTION FirstDone;
COMMIT TRANSACTION;
SELECT UserName, Balance FROM Users WHERE UserID IN (3, 4);   -- 501000 and 500000
GO

-- 4. TRY...CATCH: the second step fails, so the first is cancelled too.
--    Hina cannot pay Rs. 900,000 because of CHECK (Balance >= 0).
BEGIN TRY
    BEGIN TRANSACTION;
    PRINT 'Open transactions: ' + CAST(@@TRANCOUNT AS VARCHAR(5));   -- 1
    UPDATE Users SET Balance = Balance + 900000 WHERE UserID = 5;
    UPDATE Users SET Balance = Balance - 900000 WHERE UserID = 4;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    PRINT 'Transfer cancelled: ' + ERROR_MESSAGE();
END CATCH;
SELECT UserName, Balance FROM Users WHERE UserID IN (4, 5);   -- both still 500000
GO

-- 5. NESTED transactions: the inner COMMIT does not save anything yet.
--    The outer ROLLBACK cancels both changes.
BEGIN TRANSACTION;
UPDATE Users SET Balance = Balance + 100 WHERE UserID = 9;
BEGIN TRANSACTION;
UPDATE Users SET Balance = Balance + 100 WHERE UserID = 10;
SELECT @@TRANCOUNT AS InsideInner;       -- 2
COMMIT TRANSACTION;
SELECT @@TRANCOUNT AS AfterInnerCommit;  -- 1
ROLLBACK TRANSACTION;
SELECT UserName, Balance FROM Users WHERE UserID IN (9, 10);  -- both still 500000
GO

-- 6. ATOMIC UPDATE: another way to stop a lost update.
--    The check and the change happen in ONE statement.
UPDATE Auctions
SET CurrentBid = 1500, HighestBidderID = 1
WHERE AuctionID = 10 AND CurrentBid < 1500;
PRINT 'Rows changed by 1500: ' + CAST(@@ROWCOUNT AS VARCHAR(5));   -- 1

UPDATE Auctions
SET CurrentBid = 1200, HighestBidderID = 2
WHERE AuctionID = 10 AND CurrentBid < 1200;
PRINT 'Rows changed by 1200: ' + CAST(@@ROWCOUNT AS VARCHAR(5));   -- 0 (too low)
GO

EXEC usp_ResetDemo;    -- put the original data back
GO
