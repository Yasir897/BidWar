/* ============================================================
   File 03 : Joins                                 (Lab 2)
   Topics  : INNER, LEFT, RIGHT, FULL OUTER, SELF JOIN,
             GROUP BY, HAVING, ORDER BY, COALESCE
   ============================================================ */
USE BidWarDB;
GO

-- 1. INNER JOIN: every item with its seller and category
SELECT I.ItemName, U.UserName AS Seller, C.CategoryName
FROM Items I
INNER JOIN Users U      ON U.UserID = I.SellerID
INNER JOIN Categories C ON C.CategoryID = I.CategoryID
ORDER BY I.ItemName;

-- 2. LEFT JOIN: every auction, even when nobody has bid
SELECT A.AuctionID, I.ItemName,
       COALESCE(U.UserName, 'No bid yet') AS HighestBidder
FROM Auctions A
INNER JOIN Items I ON I.ItemID = A.ItemID
LEFT JOIN Users U  ON U.UserID = A.HighestBidderID
ORDER BY A.AuctionID;

-- 3. RIGHT JOIN: every item, even when it has no auction (Study Table)
SELECT I.ItemName, COALESCE(A.Status, 'Not listed') AS AuctionStatus
FROM Auctions A
RIGHT JOIN Items I ON I.ItemID = A.ItemID
ORDER BY I.ItemID;

-- 4. FULL OUTER JOIN: unmatched rows from BOTH sides appear
--    (users nobody invited, and users who never invited anyone)
SELECT COALESCE(U.UserName, 'Invited nobody') AS NewUser,
       COALESCE(R.UserName, 'Joined alone')   AS InvitedBy
FROM Users U
FULL OUTER JOIN Users R ON R.UserID = U.ReferredBy
ORDER BY InvitedBy, NewUser;

-- 5. SELF JOIN: each user and the user who invited them
SELECT U.UserName, COALESCE(R.UserName, 'Joined alone') AS InvitedBy
FROM Users U
LEFT JOIN Users R ON R.UserID = U.ReferredBy
ORDER BY U.UserID;

-- 6. GROUP BY + HAVING: users who placed two or more bids
SELECT U.UserName, COUNT(B.BidID) AS TotalBids, MAX(B.Amount) AS BiggestBid
FROM Users U
INNER JOIN Bids B ON B.UserID = U.UserID
GROUP BY U.UserName
HAVING COUNT(B.BidID) >= 2
ORDER BY TotalBids DESC, U.UserName;
GO
