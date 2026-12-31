/* ============================================================
   File 14 : Security                              (Lab 11)
   Topics  : users, roles, GRANT, DENY, REVOKE,
             EXECUTE AS USER, REVERT, least privilege
   ============================================================ */
USE BidWarDB;
GO
-- Remove old users and roles, so this file can run again
DROP USER IF EXISTS BidderUser;
DROP USER IF EXISTS AuditorUser;
DROP ROLE IF EXISTS BidderRole;
DROP ROLE IF EXISTS AuditorRole;
GO

-- 1. Two users (for testing) and two roles
CREATE USER BidderUser  WITHOUT LOGIN;
CREATE USER AuditorUser WITHOUT LOGIN;
CREATE ROLE BidderRole;
CREATE ROLE AuditorRole;
ALTER ROLE BidderRole  ADD MEMBER BidderUser;
ALTER ROLE AuditorRole ADD MEMBER AuditorUser;
GO

-- 2. A bidder can see live auctions and place a bid. Nothing more.
GRANT SELECT  ON vw_LiveAuctions TO BidderRole;
GRANT EXECUTE ON usp_PlaceBid    TO BidderRole;
DENY  DELETE  ON Bids            TO BidderRole;

-- 3. An auditor can read bids and the log, but cannot change them.
GRANT SELECT ON Bids   TO AuditorRole;
GRANT SELECT ON BidLog TO AuditorRole;
DENY INSERT, UPDATE, DELETE ON Bids   TO AuditorRole;
DENY INSERT, UPDATE, DELETE ON BidLog TO AuditorRole;
GO

-- 4. Test the bidder
EXECUTE AS USER = 'BidderUser';
SELECT USER_NAME() AS WhoAmI;
SELECT AuctionID, ItemName, CurrentBid FROM vw_LiveAuctions;   -- allowed
BEGIN TRY
    SELECT * FROM Users;                                       -- blocked
END TRY
BEGIN CATCH
    PRINT 'Blocked: ' + ERROR_MESSAGE();
END CATCH;
BEGIN TRY
    DELETE FROM Bids;                                          -- blocked
END TRY
BEGIN CATCH
    PRINT 'Blocked: ' + ERROR_MESSAGE();
END CATCH;
REVERT;
GO

-- 5. Test the auditor
EXECUTE AS USER = 'AuditorUser';
SELECT TOP (5) * FROM BidLog ORDER BY LogID DESC;              -- allowed
BEGIN TRY
    EXEC usp_PlaceBid 6, 1, 25000;                             -- blocked
END TRY
BEGIN CATCH
    PRINT 'Blocked: ' + ERROR_MESSAGE();
END CATCH;
REVERT;
GO

-- 6. REVOKE: give a permission, then take it back
GRANT  SELECT ON Items TO AuditorRole;
REVOKE SELECT ON Items FROM AuditorRole;
GO

-- 7. Report: all permissions of our two roles
SELECT P.name AS RoleName, D.state_desc AS State,
       D.permission_name AS Permission, OBJECT_NAME(D.major_id) AS ObjectName
FROM sys.database_permissions D
JOIN sys.database_principals P ON P.principal_id = D.grantee_principal_id
WHERE P.name IN ('BidderRole', 'AuditorRole')
ORDER BY RoleName, ObjectName, Permission;
GO
SELECT USER_NAME() AS BackToAdmin;     -- dbo
GO
