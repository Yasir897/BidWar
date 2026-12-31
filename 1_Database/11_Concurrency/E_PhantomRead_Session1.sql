/* File 11E : Phantom read - SESSION 1 (Labs 9, 10)
   Run this first, then run Session 2 within 5 seconds. */
USE BidWarDB;
GO
-- EXPECTED: the second count is one more than the first (a phantom row).
-- FIX: change READ COMMITTED to SERIALIZABLE and run both sessions again.
--      Session 2 must then wait, and both counts are the same.
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
BEGIN TRANSACTION;
SELECT COUNT(*) AS FirstCount FROM Items WHERE CategoryID = 11;
WAITFOR DELAY '00:00:10';
SELECT COUNT(*) AS SecondCount FROM Items WHERE CategoryID = 11;
COMMIT TRANSACTION;
GO
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
GO
