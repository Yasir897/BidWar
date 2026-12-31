/* File 11F : Deadlock - SESSION 2 (Labs 9, 10)
   Run this within 5 seconds of Session 1. */
USE BidWarDB;
GO
-- This session locks user 10, then wants user 9 (the opposite order).
BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE Users SET Balance = Balance WHERE UserID = 10;
    WAITFOR DELAY '00:00:08';
    UPDATE Users SET Balance = Balance WHERE UserID = 9;
    COMMIT TRANSACTION;
    PRINT 'Session 2 finished.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    PRINT 'Session 2 failed. Error ' + CAST(ERROR_NUMBER() AS VARCHAR(10));
    PRINT ERROR_MESSAGE();
END CATCH;
GO
