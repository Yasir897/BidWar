/* ============================================================
   File 02 : Insert the sample data                (Lab 1)
   Topics  : INSERT, UPDATE with a subquery
   Run once, after File 01.
   ============================================================ */
USE BidWarDB;
GO

-- Hamza and Iqra never bid. This helps us show LEFT JOIN and NOT EXISTS.
INSERT INTO Users (UserID, UserName, City, ReferredBy)
VALUES
(1,  'Ali',    'Lahore',  NULL),
(2,  'Sara',   'Karachi', 1),
(3,  'Ahmed',  'Lahore',  1),
(4,  'Hina',   'Karachi', 2),
(5,  'Usman',  'Lahore',  3),
(6,  'Ayesha', 'Karachi', 2),
(7,  'Bilal',  'Lahore',  NULL),
(8,  'Zara',   'Karachi', 7),
(9,  'Hamza',  'Lahore',  7),
(10, 'Iqra',   'Karachi', NULL);
GO

INSERT INTO Categories (CategoryID, CategoryName, ParentID)
VALUES
(1,  'Electronics',  NULL),
(2,  'Sports',       NULL),
(3,  'Home',         NULL),
(4,  'Collectibles', NULL),
(5,  'Mobiles',      1),
(6,  'Laptops',      1),
(7,  'Gaming',       1),
(8,  'Consoles',     7),
(9,  'Cricket',      2),
(10, 'Cycles',       2),
(11, 'Furniture',    3),
(12, 'Watches',      4),
(13, 'Art',          4),
(14, 'Metals',       4);
GO

-- Item 11 has no auction yet
INSERT INTO Items (ItemID, ItemName, Description, CategoryID, SellerID)
VALUES
(1,  'iPhone 14',         'Used phone in excellent condition with box',  5,  1),
(2,  'Gaming Laptop',     'Fast laptop with a graphics card',            6,  2),
(3,  'PlayStation 5',     'Console with two controllers',                8,  1),
(4,  'Signed Cricket Ball','Ball signed by a national team player',     9,  3),
(5,  'Gold Plated Bar',   'Shiny gold plated bar for display',           14, 4),
(6,  'Velvet Sofa',       'Three seat green velvet sofa',                11, 5),
(7,  'Vintage Watch',     'Classic hand wound wrist watch',              12, 2),
(8,  'Road Bike',         'Light road bike with disc brakes',            10, 6),
(9,  'Flower Painting',   'Oil painting of flowers in a vase',           13, 8),
(10, 'Mystery Box',       'Nobody knows what is inside',                 4,  8),
(11, 'Study Table',       'Wooden table with two drawers',               11, 5);
GO

INSERT INTO Auctions (AuctionID, ItemID, StartPrice, MinStep, EndTime)
VALUES
(1,  1,  90000,  1000, DATEADD(HOUR, 3,  GETDATE())),
(2,  2,  120000, 2000, DATEADD(HOUR, 6,  GETDATE())),
(3,  3,  80000,  1000, DATEADD(HOUR, 9,  GETDATE())),
(4,  4,  5000,   500,  DATEADD(HOUR, 12, GETDATE())),
(5,  5,  8000,   500,  DATEADD(HOUR, 15, GETDATE())),
(6,  6,  25000,  1000, DATEADD(HOUR, 18, GETDATE())),
(7,  7,  40000,  1000, DATEADD(HOUR, 21, GETDATE())),
(8,  8,  15000,  500,  DATEADD(HOUR, 24, GETDATE())),
(9,  9,  30000,  1000, DATEADD(HOUR, 27, GETDATE())),
(10, 10, 1000,   100,  DATEADD(HOUR, 30, GETDATE()));
GO

INSERT INTO Bids (AuctionID, UserID, Amount)
VALUES
(1, 3, 90000),  (1, 5, 95000),  (1, 3, 101000),
(2, 4, 120000), (2, 6, 126000),
(3, 2, 80000),  (3, 7, 83000),  (3, 2, 86000), (3, 8, 90000),
(4, 5, 5000),   (4, 1, 6500),
(5, 6, 8000),
(7, 1, 40000),  (7, 3, 45000),
(9, 7, 30000),  (9, 4, 33000);
GO

-- Save the highest bid of each auction in the Auctions table
UPDATE Auctions
SET CurrentBid = (SELECT MAX(B.Amount) FROM Bids B
                  WHERE B.AuctionID = Auctions.AuctionID)
WHERE AuctionID IN (SELECT AuctionID FROM Bids);

UPDATE Auctions
SET HighestBidderID = (SELECT B.UserID FROM Bids B
                       WHERE B.AuctionID = Auctions.AuctionID
                         AND B.Amount = Auctions.CurrentBid)
WHERE CurrentBid > 0;
GO

SELECT * FROM Users;
SELECT * FROM Categories;
SELECT * FROM Items;
SELECT * FROM Auctions;
SELECT * FROM Bids;
GO
