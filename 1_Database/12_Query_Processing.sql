/* ============================================================
   File 12 : Query processing                    (Labs 6, 7)
   Topics  : relational algebra, query tree, query stages,
             logical and physical plan
   ============================================================ */
USE BidWarDB;
GO

-- PART A: relational algebra written in SQL

-- 1. Selection:  sigma City = 'Lahore' (Users)
SELECT * FROM Users WHERE City = 'Lahore';

-- 2. Projection: pi City (Users)
SELECT DISTINCT City FROM Users;

-- 3. Join:       Items JOIN Users
SELECT I.ItemName, U.UserName
FROM Items I JOIN Users U ON U.UserID = I.SellerID;

-- 4. Union: users who sell OR bid
SELECT SellerID AS UserID FROM Items
UNION
SELECT UserID FROM Bids;

-- 5. Intersection: users who sell AND bid
SELECT SellerID AS UserID FROM Items
INTERSECT
SELECT UserID FROM Bids;

-- 6. Difference: users who never bid
SELECT UserID FROM Users
EXCEPT
SELECT UserID FROM Bids;
GO

/* PART B: query tree of this query

   SELECT I.ItemName FROM Items I
   JOIN Users U ON U.UserID = I.SellerID WHERE U.City = 'Lahore';

              pi ItemName
                   |
          JOIN UserID = SellerID
             /             \
         Items       sigma City = 'Lahore'
                             |
                           Users
*/

/* PART C: which stage rejects a wrong query?
   Remove the two dashes, run ONE line, read the error, put them back.

   Parsing stage  (syntax error, Msg 102 or 156)                    */
-- SELECT * FORM Users;
/* Binding stage  (table or column does not exist, Msg 208 and 207) */
-- SELECT * FROM Buyers;
-- SELECT Phone FROM Users;
/* Execution stage (depends on the data, Msg 8134 divide by zero)   */
-- SELECT 100 / 0;

-- PART D: show the plan as rows. The query itself does not run.
-- Look at the columns PhysicalOp, LogicalOp and TotalSubtreeCost.
GO
SET SHOWPLAN_ALL ON;
GO
SELECT I.ItemName
FROM Items I
JOIN Users U ON U.UserID = I.SellerID
WHERE U.City = 'Lahore';
GO
SET SHOWPLAN_ALL OFF;
GO
