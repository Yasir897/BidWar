/* ============================================================
   File 04 : Subqueries, CTEs and Views            (Lab 3)
   Topics  : single-row subquery, IN, ALL, EXISTS, NOT EXISTS,
             CTE, recursive CTE, CREATE VIEW
   ============================================================ */
USE BidWarDB;
GO

-- 1. Single-row subquery: the most expensive bid
SELECT AuctionID, UserID, Amount
FROM Bids
WHERE Amount = (SELECT MAX(Amount) FROM Bids);

-- 2. IN: users who are selling at least one item
SELECT UserName FROM Users
WHERE UserID IN (SELECT SellerID FROM Items);

-- 3. ALL: bids that are higher than every bid on auction 3
SELECT BidID, AuctionID, Amount FROM Bids
WHERE Amount > ALL (SELECT Amount FROM Bids WHERE AuctionID = 3);

-- 4. EXISTS: auctions that have at least one bid
SELECT A.AuctionID, A.CurrentBid FROM Auctions A
WHERE EXISTS (SELECT 1 FROM Bids B WHERE B.AuctionID = A.AuctionID);

-- 5. NOT EXISTS: users who never placed a bid (Hamza and Iqra)
SELECT U.UserName FROM Users U
WHERE NOT EXISTS (SELECT 1 FROM Bids B WHERE B.UserID = U.UserID);

-- 6. Subquery in SELECT: number of bids on each auction
SELECT A.AuctionID,
       (SELECT COUNT(*) FROM Bids B WHERE B.AuctionID = A.AuctionID) AS TotalBids
FROM Auctions A;
GO

-- 7. CTE: average bid of each auction, then keep only the big ones
WITH AverageBids AS
(
    SELECT AuctionID, AVG(Amount) AS AvgBid
    FROM Bids
    GROUP BY AuctionID
)
SELECT I.ItemName, AB.AvgBid
FROM AverageBids AB
JOIN Auctions A ON A.AuctionID = AB.AuctionID
JOIN Items I    ON I.ItemID = A.ItemID
WHERE AB.AvgBid > 50000;
GO

-- 8. View with a recursive CTE: full path of each category
--    Example: Electronics > Gaming > Consoles
CREATE OR ALTER VIEW vw_CategoryPath
AS
WITH CategoryTree AS
(
    -- anchor: main categories
    SELECT CategoryID, CategoryName, 1 AS Level,
           CAST(CategoryName AS VARCHAR(200)) AS FullPath
    FROM Categories
    WHERE ParentID IS NULL
    UNION ALL
    -- recursive part: children of the rows found so far
    SELECT C.CategoryID, C.CategoryName, T.Level + 1,
           CAST(T.FullPath + ' > ' + C.CategoryName AS VARCHAR(200))
    FROM Categories C
    JOIN CategoryTree T ON C.ParentID = T.CategoryID
)
SELECT CategoryID, CategoryName, Level, FullPath
FROM CategoryTree;
GO
SELECT * FROM vw_CategoryPath ORDER BY FullPath;
GO

-- 9. View: everything the website needs about an auction
CREATE OR ALTER VIEW vw_AuctionDetails
AS
SELECT A.AuctionID, I.ItemID, I.ItemName, I.Description,
       P.FullPath AS CategoryPath,
       S.UserName AS Seller, S.City AS SellerCity,
       A.StartPrice, A.MinStep, A.CurrentBid,
       COALESCE(H.UserName, 'No bid yet') AS HighestBidder,
       (SELECT COUNT(*) FROM Bids B WHERE B.AuctionID = A.AuctionID) AS TotalBids,
       A.EndTime, A.Status
FROM Auctions A
JOIN Items I           ON I.ItemID = A.ItemID
JOIN Users S           ON S.UserID = I.SellerID
JOIN vw_CategoryPath P ON P.CategoryID = I.CategoryID
LEFT JOIN Users H      ON H.UserID = A.HighestBidderID;
GO

-- 10. View: only auctions that are open right now
CREATE OR ALTER VIEW vw_LiveAuctions
AS
SELECT * FROM vw_AuctionDetails
WHERE Status = 'Live' AND EndTime > GETDATE();
GO
SELECT AuctionID, ItemName, CategoryPath, CurrentBid, HighestBidder, TotalBids
FROM vw_LiveAuctions
ORDER BY AuctionID;
GO
