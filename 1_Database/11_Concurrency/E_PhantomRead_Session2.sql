/* File 11E : Phantom read - SESSION 2 (Labs 9, 10)
   Run this within 5 seconds of Session 1. */
USE BidWarDB;
GO
INSERT INTO Items (ItemID, ItemName, CategoryID, SellerID)
VALUES (99, 'Phantom Chair', 11, 5);
PRINT 'Session 2 added a new row.';

-- Remove the test row after Session 1 has finished
WAITFOR DELAY '00:00:12';
DELETE FROM Items WHERE ItemID = 99;
GO
