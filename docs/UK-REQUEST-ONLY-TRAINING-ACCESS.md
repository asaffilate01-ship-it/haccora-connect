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

## Finding requests and recovering a lost code

In Platform → Sales & enquiries → Website enquiries, select the request type
to separate guided practice from full demo requests. These are untrusted display
labels, not proof of approval. The existing audited enquiry status is unchanged.

The practice code is stored as a SHA-256 digest; the old plaintext cannot be
recovered from the database. If it is lost, an authorised owner must explicitly
approve a rotation, inform any previously approved recipients and replace the
protected acceptance secret. Do not rotate a working shared code just to answer
an enquiry. The current cohort has separate credentials from the full demo.

For an approved rotation, run `node scripts/prepare-practice-code.mjs` in a
private interactive terminal on the owner's machine (never in Actions, a shared
terminal or a recorded session). It generates a new random code and a separate
digest-only SQL statement for the authorised Lovable database editor. The script
does not connect to any database. The statement only changes the training
singleton if it exists and there are no unexpired sessions. Verify the intended
project first, check that exactly one row was returned, store the new code in the
owner's password manager, set the protected hosted acceptance secret separately
and complete the hosted acceptance check before distributing access. A zero-row
result means no rotation; investigate rather than overriding the guard.

## Owner dashboard: prepare a code

After the code-preparation release is deployed, sign into the real application
as a platform owner, complete MFA step-up, and open Sales & enquiries →
Training access codes. This panel generates a **candidate** private code locally
in the browser. It does not read existing codes, activate either portal or
grant access. Use a trusted private device and save the code in a password
manager before leaving the section; clear the preparation when finished.

For practice, the panel produces only a digest-based SQL statement for the
authorised Haccora database operator. For the full demo, it produces a separate
code for the protected `training` environment's `DEMO_TRAINING_CODE` secret.
Configure and verify the isolated backend first. Neither code is issued to a
requester until the corresponding protected hosted acceptance passes.

## Consolidated Lovable deployment

The same-project interactive demo and guided practice share the practice
cohort code. Use the guided practice and interactive demo option in the owner
code panel. The separate independent full application option is not required
for the simulation. Historic full-demo enquiries remain visible in the demo
filter and need an explicit explanation of which environment is being offered.
