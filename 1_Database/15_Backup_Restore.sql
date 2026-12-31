/* ============================================================
   File 15 : Backup and restore                 (Labs 9, 11)
   Topics  : FULL recovery, full backup, log backup, VERIFYONLY,
             restore to a point in time
   Before you run: the folder C:\SQLBackups must exist.
   The restore goes into a NEW database, so BidWarDB is safe.
   Run the whole file together, because it uses variables.
   ============================================================ */
USE master;
GO
IF DB_ID('BidWarDB_Restore') IS NOT NULL
    DROP DATABASE BidWarDB_Restore;
GO
ALTER DATABASE BidWarDB SET RECOVERY FULL;
GO

-- 1. Full backup, then check the file
BACKUP DATABASE BidWarDB
TO DISK = 'C:\SQLBackups\BidWarDB_full.bak' WITH INIT, CHECKSUM;

IF @@ERROR <> 0
BEGIN
    PRINT 'Backup failed. Create the folder C:\SQLBackups and run the file again.';
    RETURN;     -- never delete data without a good backup
END;

RESTORE VERIFYONLY FROM DISK = 'C:\SQLBackups\BidWarDB_full.bak' WITH CHECKSUM;

-- 2. An accident: somebody deletes the audit log
DECLARE @GoodTime DATETIME;
WAITFOR DELAY '00:00:02';
SET @GoodTime = GETDATE();           -- everything is still fine here
WAITFOR DELAY '00:00:02';

SELECT COUNT(*) AS LogRowsBefore FROM BidWarDB.dbo.BidLog;
DELETE FROM BidWarDB.dbo.BidLog;
SELECT COUNT(*) AS LogRowsAfterAccident FROM BidWarDB.dbo.BidLog;

-- 3. Back up the transaction log (it remembers every change)
BACKUP LOG BidWarDB
TO DISK = 'C:\SQLBackups\BidWarDB_log.trn' WITH INIT, CHECKSUM;

-- 4. Restore the full backup, then the log up to the good time
RESTORE DATABASE BidWarDB_Restore
FROM DISK = 'C:\SQLBackups\BidWarDB_full.bak'
WITH MOVE 'BidWarDB'     TO 'C:\SQLBackups\BidWarDB_Restore.mdf',
     MOVE 'BidWarDB_log' TO 'C:\SQLBackups\BidWarDB_Restore_log.ldf',
     NORECOVERY;

RESTORE LOG BidWarDB_Restore
FROM DISK = 'C:\SQLBackups\BidWarDB_log.trn'
WITH STOPAT = @GoodTime, RECOVERY;
GO

-- 5. The deleted rows exist in the restored copy
SELECT COUNT(*) AS LogRowsRecovered FROM BidWarDB_Restore.dbo.BidLog;
GO

-- 6. Copy them back into the real database
SET IDENTITY_INSERT BidWarDB.dbo.BidLog ON;
INSERT INTO BidWarDB.dbo.BidLog
    (LogID, AuctionID, UserID, ActionType, OldAmount, NewAmount, ChangedBy, ChangedAt)
SELECT LogID, AuctionID, UserID, ActionType, OldAmount, NewAmount, ChangedBy, ChangedAt
FROM BidWarDB_Restore.dbo.BidLog;
SET IDENTITY_INSERT BidWarDB.dbo.BidLog OFF;

SELECT COUNT(*) AS LogRowsNow FROM BidWarDB.dbo.BidLog;
GO

-- 7. Clean up the copy. SIMPLE stops the log file from growing.
DROP DATABASE BidWarDB_Restore;
ALTER DATABASE BidWarDB SET RECOVERY SIMPLE;
GO
