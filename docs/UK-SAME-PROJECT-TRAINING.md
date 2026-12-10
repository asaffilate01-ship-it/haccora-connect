# Same-project UK training sandbox

The canonical guided practice entry is `https://haccora.co.uk/practice`. It uses the existing Lovable deployment and its Supabase service connection, but only reads and writes dedicated training sandbox tables. The canonical `/training` and `/demo` entries serve the explicitly labelled simulated workspace when the independent full demo is not configured. `/full-demo` and the dedicated demo host still fail closed until that separate backend is activated. It does not use production authentication, customer records, platform operator grants, Stripe, external messaging, AI providers or production workflows.

The practice workspace simulates eight role views and five business formats plus a separate franchise partner. Each browser session gets its own fictional state for one hour. The owner can create one additional business and first premises. Role switching, evidence logging, review outcomes, CSV export, reset and sign-out are wired to sandbox state. Inspector and platform auditor roles are read-only for records. The platform roles are simulations only. Practice modules are representative exercises, not the full operational feature set or live compliance certification.

## Activation

Apply the additive migration `20261205160000_shared_training_sandbox.sql` through the approved database migration workflow. No default code is created. Generate a unique random code of at least 16 characters (prefer 32 random bytes encoded as hex). Hash it with SHA-256 locally. Using the protected database administrator, insert the lowercase hexadecimal digest into the singleton settings row with enabled=true. Rotate the generation UUID whenever rotating the code to invalidate old sessions. Never place the code in source, a VITE variable, URL or logs.

Publish the verified main release to the existing Lovable project. Confirm the canonical /practice path serves the guided training entry rather than the production login. Lovable secondary domains may redirect to the primary domain, so link to /practice for guided exercises, not /login. Use /demo for the same-project interactive demonstration; /full-demo checks the independent full application. Test a private code, role and premises changes, saving evidence, a separate session, inspector read-only, the sixth business, CSV export, session expiry and sign-out. Verify the real customer application still uses its existing auth flow. Do not advertise this as live production functionality.

## Guided learning and linked exercises

Every practice module now includes a three-step walkthrough, fictional example and next action. The training academy shows progress scoped to the current business, premises and role. Loading a sample does not save it. Progress is recorded only after a successful practice write or explicit read-only evidence review. Existing sessions remain compatible.

The simulated fridge uses a fictional internal 5°C target. A higher reading automatically becomes an open case; owner, manager and chef can resolve the specific case with a separate linked record while preserving the original. Accepted goods-in creates a linked stock receipt using the submitted batch and quantity. A delivery flagged for review does not create a receipt. These are training-only examples, not legal guidance, a full stock ledger or certification. No production integrations are called.

## Equipment and evidence practice

Equipment assets have server-generated training identities and real printable QR codes, distinct from production URLs. Use the camera, an image of the QR, or exact code entry. Camera decoding uses the already-installed ZXing browser library served from the same origin; no camera frames leave the browser. Scans and equipment events are saved with server time, optional client device time and opt-in approximate GPS (client-reported, not proof of attendance). Owners and managers can register and retire equipment; inspectors cannot change operational evidence. Inspectors may create a scan access record. Equipment checks may link to the current role's scan and flagged checks feed the action queue. Audit CSV and printable browser reports are limited to the active premises and visible records. Session reset deliberately clears practice evidence. Do not submit customer data or personal images.

## Private practice photos and videos

The training equipment event accepts one photo or short video, with up to four attachments per session. Photos are resized and re-encoded in the browser to remove original EXIF metadata, and videos are stored as selected (use fictional equipment only; avoid people, audio and sensitive metadata). Server validation checks allowed file types, signatures, byte limits and a SHA-256 checksum. It does not certify files as malware-free. Media bytes are stored separately in `training_sandbox_media`; only the current private session and visible premises record can retrieve an attachment. Audit records contain the reference, server date/time, client-reported device event timestamp and optional GPS, byte count and checksum. These are metadata stamps, not permanently burned into the pixels. Logout and expired session cleanup delete attachments through a foreign-key cascade; reset removes the old linked attachments. Migration 20261205194452_training_sandbox_media.sql must be applied through the approved migration path before enabling uploads. Do not apply to real customer evidence tables.

## Traceability and mock recall

Accept a fictional delivery in Goods in to create a stock receipt. In Batch traceability, choose the accepted delivery and save a trace. A manager can then select the traced delivery in Mock recalls, record the containment plan and resolve its linked corrective action. The original delivery, trace, recall and closure remain separately attributable. An inspector can review them without editing evidence. Rejected deliveries, duplicate traces, duplicate recalls and other premises' records are not selectable. Audit exports include linked source identifiers and batch quantities. No real recall, supplier message or inventory update is issued.

## Consolidated private access

The same-project interactive demonstration and guided practice share the same
cohort code and isolated session, including when a visitor switches between the
two routes. Both use the existing dedicated sandbox tables. The code never
authenticates a real customer or creates a platform operator. No second project
is required for these representative exercises. The separately configured
full application, if enabled later, retains its own distinct credentials.
