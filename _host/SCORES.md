# Score source

The installed Windows Steam build writes `records.xml` beside `output_log.txt` in `%USERPROFILE%\AppData\LocalLow\Steel Crate Games\Keep Talking and Nobody Explodes`.

Read-only inspection of its `ktane_Data/Managed/Assembly-CSharp.dll` confirmed:

- `GameRecord` serializes RecordID, MissionID, Seed, Result, TimeElapsed, RealTimeElapsed and FreeplaySettings. `GameResultEnum.Defused` is the successful result.
- `GameplayState.OnBombSolved` calls `SetResult` with the bomb timer's TimeElapsed and gameplay state's GetElapsedRealTime. Ranking uses RealTimeElapsed seconds, converted to milliseconds, rather than the strike-accelerated bomb timer.
- `Bomb.BombSolved` logs `A winner is you!!` before calling GameplayState.OnBombSolved.
- `RecordManager.SetResult` marks records dirty. `StartNewRound` flushes the previous current record through `WriteRecordsSaveData`; scores may not appear until the next round. FileUtilityHelper saves using UTF-8 XmlSerializer.

The local live log on inspection had one failed round (seed 2142626165), zero loaded historical records, and no records.xml yet. No real successful result was available to exercise end-to-end. Fixture XML follows the inspected serialized public fields. No game file was modified or mission started.

`createScores({logFile, recordsFile, storeFile})` reads only game files; storeFile must be a separate private gateway data file. Call `assign(session, handle)` when the verified defuser claims the seat, `leave(session)` when it expires or leaves, and `poll()` every second. `snapshot()` polls and returns `{rows,error}`. Group rows by both `mission` and `settings`; sort elapsedMs ascending within each group. Each row is a handle's fastest completed result for that group.

Bomb generation must be observed after assignment, followed by round start and success. Correlation uses the exact generated seed in records.xml. Historical entries, repeated seeds, failed games, freeplay, late assignments, seat/handle changes, malformed input and log rotation are excluded. Unflushed pending attribution intentionally does not survive a gateway restart. Handles identify self-selected event participants, not verified external identities.
