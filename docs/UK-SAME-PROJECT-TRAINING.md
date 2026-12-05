# Same-project UK training sandbox

The canonical `https://haccora.co.uk/training` entry (also available directly at `https://demo.haccora.co.uk/training` if the hosting alias preserves the host) uses the existing Lovable deployment and its Supabase service connection, but only reads and writes the two dedicated training sandbox tables. It does not use production authentication, customer records, platform operator grants, Stripe, external messaging, AI providers or production workflows.

The practice workspace simulates eight role views and five business formats plus a separate franchise partner. Each browser session gets its own fictional state for one hour. The owner can create one additional business and first premises. Role switching, evidence logging, review outcomes, CSV export, reset and sign-out are wired to sandbox state. Inspector and platform auditor roles are read-only for records. The platform roles are simulations only. Practice modules are representative exercises, not the full operational feature set or live compliance certification.

## Activation

Apply the additive migration `20261205160000_shared_training_sandbox.sql` through the approved database migration workflow. No default code is created. Generate a unique random code of at least 16 characters (prefer 32 random bytes encoded as hex). Hash it with SHA-256 locally. Using the protected database administrator, insert the lowercase hexadecimal digest into the singleton settings row with enabled=true. Rotate the generation UUID whenever rotating the code to invalidate old sessions. Never place the code in source, a VITE variable, URL or logs.

Publish the verified main release to the existing Lovable project. Confirm the canonical /training path serves the training entry rather than the production login. Lovable secondary domains may redirect to the primary domain, so link to /training, not /login. Test a private code, role and premises changes, saving evidence, a separate session, inspector read-only, the sixth business, CSV export, session expiry and sign-out. Verify the real customer application still uses its existing auth flow. Do not advertise this as live production functionality.

## Guided learning and linked exercises

Every practice module now includes a three-step walkthrough, fictional example and next action. The training academy shows progress scoped to the current business, premises and role. Loading a sample does not save it. Progress is recorded only after a successful practice write or explicit read-only evidence review. Existing sessions remain compatible.

The simulated fridge uses a fictional internal 5°C target. A higher reading automatically becomes an open case; owner, manager and chef can resolve the specific case with a separate linked record while preserving the original. Accepted goods-in creates a linked stock receipt using the submitted batch and quantity. A delivery flagged for review does not create a receipt. These are training-only examples, not legal guidance, a full stock ledger or certification. No production integrations are called.

## Equipment and evidence practice

Equipment assets have server-generated training identities and real printable QR codes, distinct from production URLs. Use the camera, an image of the QR, or exact code entry. Camera decoding uses the already-installed ZXing browser library served from the same origin; no camera frames leave the browser. Scans and equipment events are saved with server time, optional client device time and opt-in approximate GPS (client-reported, not proof of attendance). Owners and managers can register and retire equipment; inspectors cannot change operational evidence. Inspectors may create a scan access record. Equipment checks may link to the current role's scan and flagged checks feed the action queue. Audit CSV and printable browser reports are limited to the active premises and visible records. Session reset deliberately clears practice evidence. Do not submit customer data or personal images.
