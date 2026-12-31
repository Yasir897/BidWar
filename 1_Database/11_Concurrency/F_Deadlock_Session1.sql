/* File 11F : Deadlock - SESSION 1 (Labs 9, 10)
   Run this first, then run Session 2 within 5 seconds. */
USE BidWarDB;
GO
-- This session locks user 9, then wants user 10.
-- EXPECTED: one of the two sessions gets error 1205 (deadlock victim).
-- FIX: both sessions should lock the rows in the SAME order (9, then 10).
BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE Users SET Balance = Balance WHERE UserID = 9;
    WAITFOR DELAY '00:00:08';
    UPDATE Users SET Balance = Balance WHERE UserID = 10;
    COMMIT TRANSACTION;
    PRINT 'Session 1 finished.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    PRINT 'Session 1 failed. Error ' + CAST(ERROR_NUMBER() AS VARCHAR(10));
    PRINT ERROR_MESSAGE();
END CATCH;
GO
