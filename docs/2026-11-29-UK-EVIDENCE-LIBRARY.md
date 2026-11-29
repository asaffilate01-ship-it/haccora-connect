# UK evidence library experience — P6/P7

- Distinguish unavailable data, loading, confirmed empty data and recent-record coverage. Retire web requests on workspace changes; native evidence refreshes on focus and foreground return.
- Filter the already-authorised Dokuvera media sample by image, video or audio. Display capture and receipt times separately in UK time and report unknown GPS precision explicitly.
- Keep inspector access read-only in both interfaces; retain existing storage rules, signed URLs and malware checks for uploaded documents.
- Reject non-HTTPS legacy document links on web. Reject empty files and expose the existing upload format list.

The Dokuvera bridge provides imported video and voice evidence when configured. This change does not enable new direct audio/video recording, expand storage permissions, verify the bridge's live configuration or add full-history pagination. The sample counts are not proof that all historical evidence is present. No new dependencies or database migrations; require current-head CI, role and device acceptance.
