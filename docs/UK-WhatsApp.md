# Haccora UK supplier WhatsApp

This is an inbound Twilio WhatsApp integration with automatic replies for one approved organisation. The optional notice worker needs a scheduler and an approved template. The provider must approve the use case and sender. Never share a sender across unrelated businesses without separate onboarding.

## Configuration

1. Register a dedicated UK mobile in the business’s Twilio account. Confirm incoming SMS and voice capabilities and UK business verification. Register the sender through Twilio’s Meta self sign-up. Keep the number separate from any existing customer support line.
2. Reconcile stock, receipt controls, itemised purchasing and supplier evidence on staging before the WhatsApp migration. Use a restorable backup and the approved managed deployment process. Keep all feature flags off.
3. Deploy whatsapp-supplier. Set HACCORA_WA_WEBHOOK_URL to the full HTTPS endpoint ending in /functions/v1/whatsapp-supplier without a query. Use exactly that URL for inbound POST on the WhatsApp sender. Keep HACCORA_TWILIO_AUTH_TOKEN and HACCORA_TWILIO_ACCOUNT_SID only in the server secret store. Set HACCORA_WA_SENDER in international format with a plus sign and HACCORA_WA_ORG to the approved UK tenant UUID. Use separate credentials for testing.
4. In a private rehearsal, enable HACCORA_WA_ENABLED=true and configure VITE_HACCORA_WA_SENDER and VITE_HACCORA_WA_ORG to match. No token belongs in the browser. The latter two values only control visibility. The webhook enforces its own account, sender and organisation. Switch off the server flag to stop all webhook processing.
5. Use an authorised test handset. Verify the returned message in Twilio and the supplier reply in purchasing. Check retention, deletion, opt-out and access procedures before live use. If provider opt-out handling is enabled, confirm the STOP callback reaches Haccora. Repeat the test after rotating credentials.

## Operator acceptance

Approvers review the exact itemised order and confirm a verified supplier number. Check that the preview contains no personal or sensitive details. The kitchen shares the temporary instruction privately. Only the matching number sending ORDER and the code receives the details. The code lasts 24 hours. ACK records the acknowledgement and advances the draft to sent. DECLINE leaves it for the kitchen to review. STOP revokes open links for this number. TRIAL returns the public application link.

Review changed or expired orders before using another channel. A requested status proves an inbound request, not successful handset delivery. Repeated provider message identifiers do not send twice. The supplier can send a fresh ORDER request before expiry if a reply was lost. The service does not accept substitutions automatically, settle money, modify stock, record receipt or send unsolicited marketing. An optional supplier alert worker runs only when both HACCORA_WA_ENABLED and HACCORA_WA_NOTICES_ENABLED are true. Leave the latter off until HACCORA_WA_TEMPLATE is an approved Twilio Content SID and the notification scheduler has a verified heartbeat. The one-variable template should say “A purchase order is available from your kitchen. Reply ORDER {{1}} to review it within 24 hours. Reply STOP to stop alerts.” The supplier must first request an order and send SUBSCRIBE with that order code before acknowledging. Consent is for future order notices for that supplier, number and kitchen. One alert is claimed per scheduler run. Never retry a claimed or uncertain message automatically. Check the provider log and reconcile manually. Provider acceptance does not confirm handset delivery.

## Social launch

Use Haccora UK as the display name. Request @haccoraofficial on Instagram, Facebook, TikTok, YouTube and X and the haccoraofficial company slug on LinkedIn. Confirm ownership and recovery methods before linking any profile to the website. Use info@haccora.co.uk as the company contact and individual administrator access.

Suggested profile text

UK kitchen checks, HACCP records and inspection preparation. Built for food businesses across all four nations. Request a two-month trial.

Website https://haccora.co.uk/

Suggested first post

Could the next shift find yesterday’s missed check? Start with one fridge, one named reviewer and a clear follow-up. See how Haccora brings the records together at https://haccora.co.uk/home
