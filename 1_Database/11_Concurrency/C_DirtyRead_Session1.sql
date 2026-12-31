/* File 11C : Dirty read - SESSION 1 (Labs 9, 10)
   Run this first, then run Session 2 within 5 seconds. */
USE BidWarDB;
GO
BEGIN TRANSACTION;
UPDATE Auctions SET CurrentBid = 999999 WHERE AuctionID = 1;

-- See the locks held by this session (X = exclusive lock)
SELECT resource_type, request_mode, request_status
FROM sys.dm_tran_locks
WHERE request_session_id = @@SPID;

WAITFOR DELAY '00:00:10';
ROLLBACK TRANSACTION;       -- 999999 was never a real price
GO
