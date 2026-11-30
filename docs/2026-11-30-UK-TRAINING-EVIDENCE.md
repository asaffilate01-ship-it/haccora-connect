# UK staff training evidence — P12

- Read complete, bounded, tenant-visible training evidence using deterministic pages. Expose read errors rather than false empty records.
- Do not reset completed or verified records when a learner returns to a course. Current schema permits one record per learner/catalogue course; renewal needs separate reviewed history.
- Save quiz results against the specific unfinished record and require confirmed persistence before reporting success. Prevent duplicate submission in the interface.
- Require manager source-review confirmation and a scoped, confirmed verification update.
- Show recorded certificate expiry, missing dates and renewal windows separately from verification; internal quizzes remain knowledge checks, not external qualifications.

This is web application hardening. No server policy or schema change, native external certificate workflow rewrite, new accredited course content or production mutation. The existing RLS and audit mechanisms remain authoritative. Fresh CI and authenticated role acceptance are required.
