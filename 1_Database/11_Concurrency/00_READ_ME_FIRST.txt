HOW TO RUN THESE DEMOS  (Labs 9 and 10)

0. On the day of the viva, first run:  EXEC usp_ResetDemo;

1. Open two query windows in SSMS on the same server.
2. Open the Session1 file in the first window and the Session2 file
   with the same letter in the second window.
3. Press F5 in Session 1, then press F5 in Session 2 within 5 seconds.
   Wait until BOTH windows have finished before you start another demo.
4. Compare what you see with the EXPECTED line inside each file.

A  Lost update            the problem: a lower bid wins
B  Lost update fixed      UPDLOCK solves it
C  Dirty read             READ UNCOMMITTED sees a fake price
D  Non-repeatable read    REPEATABLE READ solves it
E  Phantom read           SERIALIZABLE solves it
F  Deadlock               error 1205, and how to avoid it
