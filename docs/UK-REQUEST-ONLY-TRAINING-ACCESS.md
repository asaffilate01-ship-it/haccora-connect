# Request-only training and demo access

## Public entry and request journey

- Guided practice: https://haccora.co.uk/practice; request via
  https://haccora.co.uk/contact?access=practice.
- Full application demo: https://haccora.co.uk/demo (also /training);
  request via https://haccora.co.uk/contact?access=demo.
- These URLs contain only a public access-type label, never a code, identity or credential.
- The request form submits the existing consent-backed demo enquiry with a bounded,
  identifying message prefix. The private Website enquiries queue is the review channel.
  Receipt is not approval. No account, code or invitation is created automatically.

## Authorised operator process

1. Review the request in the platform Website enquiries queue; confirm the intended
   use, learner cohort and contact identity. Use the existing MFA-protected owner
   status update and audit trail.
2. Approve only after the corresponding protected hosted acceptance has passed.
   Supply the appropriate private code separately over an approved private channel.
   Never store codes or passwords in enquiry messages, URLs, source, audit notes or analytics.
3. Practice uses isolated, expiring fictional sessions with the managed sandbox code.
   Full demo uses a separate disposable backend and its private tenant-role code.
   Do not distribute privileged platform operator credentials.
4. Mark the enquiry handled after delivering access. Rotate codes when a cohort ends
   or access is compromised. Existing practice code rotation invalidates sessions;
   the full demo requires its separate supported account and session revocation process.
5. Do not offer access to an inactive or stale deployment. Requests can be received
   before activation, but the operator must not claim it is ready.

The current shared/cohort codes are not individual recipient invitations.
Per-request expiring invitations, recipient-specific revocation and delivery audit
remain future work; do not imply those controls exist. Live enquiry delivery and
private-code acceptance need hosted verification. No live provider or production
configuration is changed by this source release.
