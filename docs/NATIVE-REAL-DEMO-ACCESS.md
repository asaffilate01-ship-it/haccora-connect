# Native real application demonstration

A dedicated training build now refuses an invalid or non-isolated backend
configuration before creating its Supabase client. It selects real seeded
tenant identities instead of accepting customer credentials. After successful
authentication the actual server-owned training scenario and role metadata must
match the selected identity.

More offers an explicit demo-role switch for a verified fictional account.
The previous private access code may be reused from memory for up to 15 minutes
from entry; ordinary sign-out clears it. Role switching still performs real
local sign-out and password authentication, and never grants privileges or
discards queued records. The app does not persist the training code.

The isolated hosted database, valid training build configuration and physical
iOS/Android acceptance are prerequisites. Platform administration remains
protected separately in the web application. This is not a substitute for
full native feature and provider parity.
