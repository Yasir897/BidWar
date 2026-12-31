/* ============================================================
   File 00 : Server memory                    (run ONCE per computer)
   Why     : when the laptop is low on RAM, SQL Server gives very
             little memory to queries and File 13 becomes slow.
             SQL Server can now keep at least 512 MB once it has it,
             and it never uses more than about 1 GB.
   ============================================================ */
EXEC sp_configure 'show advanced options', 1;
RECONFIGURE;
EXEC sp_configure 'min server memory (MB)', 512;
EXEC sp_configure 'max server memory (MB)', 1024;
RECONFIGURE;
GO
