/* ============================================================
   File 16 : Distributed database                 (Lab 12)
   Topics  : horizontal, vertical and mixed fragmentation,
             full and partial replication, reconstruction
   NOTE    : Two databases on one server act as two sites,
             the same way as in the lab manual.
   ============================================================ */
USE master;
GO
IF DB_ID('BidWar_Lahore')  IS NULL CREATE DATABASE BidWar_Lahore;
GO
IF DB_ID('BidWar_Karachi') IS NULL CREATE DATABASE BidWar_Karachi;
GO

-- ================= LAHORE SITE =================
USE BidWar_Lahore;
GO
DROP TABLE IF EXISTS Users_Lahore, User_Basic, User_Wallet, Lahore_Names, Categories;
GO
-- 1. Horizontal fragmentation: only the ROWS of Lahore
SELECT UserID, UserName, City, Balance
INTO Users_Lahore
FROM BidWarDB.dbo.Users
WHERE City = 'Lahore';

-- 2. Vertical fragmentation: divide the COLUMNS, keep the key in both
SELECT UserID, UserName, City INTO User_Basic  FROM Users_Lahore;
SELECT UserID, Balance        INTO User_Wallet FROM Users_Lahore;

-- 3. Mixed fragmentation: Lahore rows AND only two columns
SELECT UserID, UserName
INTO Lahore_Names
FROM BidWarDB.dbo.Users
WHERE City = 'Lahore';

-- 4. Full replication: a complete copy of Categories
SELECT CategoryID, CategoryName, ParentID
INTO Categories
FROM BidWarDB.dbo.Categories;
GO

-- ================= KARACHI SITE =================
USE BidWar_Karachi;
GO
DROP TABLE IF EXISTS Users_Karachi, Categories, Main_Categories;
GO
SELECT UserID, UserName, City, Balance
INTO Users_Karachi
FROM BidWarDB.dbo.Users
WHERE City = 'Karachi';

SELECT CategoryID, CategoryName, ParentID
INTO Categories
FROM BidWarDB.dbo.Categories;

-- 5. Partial replication: copy only the main categories
SELECT CategoryID, CategoryName
INTO Main_Categories
FROM BidWarDB.dbo.Categories
WHERE ParentID IS NULL;
GO

-- ================= MAIN SITE =================
USE BidWarDB;
GO
-- 6. Reconstruction: join both sites again.
--    The user of this view does not need to know where the rows are stored.
CREATE OR ALTER VIEW vw_AllSites
AS
SELECT UserID, UserName, City, Balance, 'Lahore Site' AS StoredAt
FROM BidWar_Lahore.dbo.Users_Lahore
UNION ALL
SELECT UserID, UserName, City, Balance, 'Karachi Site'
FROM BidWar_Karachi.dbo.Users_Karachi;
GO
SELECT * FROM vw_AllSites ORDER BY UserID;

-- 7. Vertical fragments joined with the key
SELECT B.UserID, B.UserName, B.City, W.Balance
FROM BidWar_Lahore.dbo.User_Basic B
JOIN BidWar_Lahore.dbo.User_Wallet W ON W.UserID = B.UserID;

-- 8. Completeness check: EXPECTED no rows (no user is missing)
SELECT UserID FROM Users
EXCEPT
SELECT UserID FROM vw_AllSites;

-- 9. Disjointness check: EXPECTED no rows (no user is on both sites)
SELECT UserID FROM BidWar_Lahore.dbo.Users_Lahore
INTERSECT
SELECT UserID FROM BidWar_Karachi.dbo.Users_Karachi;
GO
