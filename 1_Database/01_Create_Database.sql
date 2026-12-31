/* ============================================================
   BidWar: Live Auction Engine
   File 01 : Create the database and tables        (Lab 1)
   Topics  : CREATE DATABASE, CREATE TABLE, PRIMARY KEY,
             FOREIGN KEY, UNIQUE, NOT NULL, CHECK, DEFAULT
   NOTE    : Running this file again deletes the old BidWarDB
             and starts fresh.
   ============================================================ */
USE master;
GO
IF DB_ID('BidWarDB') IS NOT NULL
BEGIN
    ALTER DATABASE BidWarDB SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE BidWarDB;
END;
GO
CREATE DATABASE BidWarDB;
GO
USE BidWarDB;
GO

-- 1. Users: people who sell and bid
CREATE TABLE Users
(
    UserID     INT          NOT NULL,
    UserName   VARCHAR(50)  NOT NULL,
    City       VARCHAR(30)  NOT NULL,
    Balance    INT          NOT NULL CONSTRAINT DF_Users_Balance DEFAULT (500000),
    ReferredBy INT          NULL,      -- the user who invited this user
    CONSTRAINT PK_Users          PRIMARY KEY (UserID),
    CONSTRAINT UQ_Users_UserName UNIQUE (UserName),
    CONSTRAINT CK_Users_City     CHECK (City IN ('Lahore', 'Karachi')),
    CONSTRAINT CK_Users_Balance  CHECK (Balance >= 0),
    CONSTRAINT FK_Users_Referred FOREIGN KEY (ReferredBy) REFERENCES Users(UserID)
);
GO

-- 2. Categories: a category can be inside another category
CREATE TABLE Categories
(
    CategoryID   INT         NOT NULL,
    CategoryName VARCHAR(50) NOT NULL,
    ParentID     INT         NULL,     -- NULL = main category
    CONSTRAINT PK_Categories        PRIMARY KEY (CategoryID),
    CONSTRAINT UQ_Categories_Name   UNIQUE (CategoryName),
    CONSTRAINT FK_Categories_Parent FOREIGN KEY (ParentID) REFERENCES Categories(CategoryID)
);
GO

-- 3. Items: things that can be sold
CREATE TABLE Items
(
    ItemID      INT          NOT NULL,
    ItemName    VARCHAR(60)  NOT NULL,
    Description VARCHAR(200) NULL,
    CategoryID  INT          NOT NULL,
    SellerID    INT          NOT NULL,
    CONSTRAINT PK_Items          PRIMARY KEY (ItemID),
    CONSTRAINT FK_Items_Category FOREIGN KEY (CategoryID) REFERENCES Categories(CategoryID),
    CONSTRAINT FK_Items_Seller   FOREIGN KEY (SellerID)   REFERENCES Users(UserID)
);
GO

-- 4. Auctions: one auction sells one item
CREATE TABLE Auctions
(
    AuctionID       INT         NOT NULL,
    ItemID          INT         NOT NULL,
    StartPrice      INT         NOT NULL,
    MinStep         INT         NOT NULL,   -- a new bid must be higher by this much
    CurrentBid      INT         NOT NULL CONSTRAINT DF_Auctions_CurrentBid DEFAULT (0),
    HighestBidderID INT         NULL,       -- NULL = no bid yet
    EndTime         DATETIME    NOT NULL,
    Status          VARCHAR(10) NOT NULL CONSTRAINT DF_Auctions_Status DEFAULT ('Live'),
    CONSTRAINT PK_Auctions            PRIMARY KEY (AuctionID),
    CONSTRAINT UQ_Auctions_Item       UNIQUE (ItemID),
    CONSTRAINT FK_Auctions_Item       FOREIGN KEY (ItemID)          REFERENCES Items(ItemID),
    CONSTRAINT FK_Auctions_Bidder     FOREIGN KEY (HighestBidderID) REFERENCES Users(UserID),
    CONSTRAINT CK_Auctions_StartPrice CHECK (StartPrice > 0),
    CONSTRAINT CK_Auctions_MinStep    CHECK (MinStep > 0),
    CONSTRAINT CK_Auctions_Status     CHECK (Status IN ('Live', 'Sold', 'Unsold'))
);
GO

-- 5. Bids: every bid that was accepted
CREATE TABLE Bids
(
    BidID     INT IDENTITY(1,1) NOT NULL,
    AuctionID INT      NOT NULL,
    UserID    INT      NOT NULL,
    Amount    INT      NOT NULL,
    BidTime   DATETIME NOT NULL CONSTRAINT DF_Bids_BidTime DEFAULT (GETDATE()),
    CONSTRAINT PK_Bids         PRIMARY KEY (BidID),
    CONSTRAINT FK_Bids_Auction FOREIGN KEY (AuctionID) REFERENCES Auctions(AuctionID),
    CONSTRAINT FK_Bids_User    FOREIGN KEY (UserID)    REFERENCES Users(UserID),
    CONSTRAINT CK_Bids_Amount  CHECK (Amount > 0)
);
GO

-- 6. BidLog: audit table, filled automatically by triggers (File 07)
CREATE TABLE BidLog
(
    LogID      INT IDENTITY(1,1) NOT NULL,
    AuctionID  INT          NOT NULL,
    UserID     INT          NULL,
    ActionType VARCHAR(20)  NOT NULL,
    OldAmount  INT          NULL,
    NewAmount  INT          NULL,
    ChangedBy  VARCHAR(128) NOT NULL CONSTRAINT DF_BidLog_ChangedBy DEFAULT (USER_NAME()),
    ChangedAt  DATETIME     NOT NULL CONSTRAINT DF_BidLog_ChangedAt DEFAULT (GETDATE()),
    CONSTRAINT PK_BidLog PRIMARY KEY (LogID)
);
GO

-- Check: six tables should appear
SELECT TABLE_NAME
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_TYPE = 'BASE TABLE'
ORDER BY TABLE_NAME;
GO
