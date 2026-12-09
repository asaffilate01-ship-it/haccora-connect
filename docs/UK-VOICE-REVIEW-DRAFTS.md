# UK voice-assisted evidence review drafts

The web AI assistant offers optional UK English dictation through the browser's
on-device speech recognition capability. It explicitly requires local processing
and declines browsers that do not expose or accept that requirement. There is no
fallback to a remote speech recognition provider, no Haccora audio capture or
storage, and no automatic AI dispatch. Users can type instead. Browser support
and language-pack availability must be checked on physical devices.

A recognition session is explicitly started and limited to 45 seconds. Discard,
navigation, hidden-page transitions and workspace/form locking stop recognition.
Only final results are offered as a separate draft; invalid or oversized results
are discarded rather than truncated. The user chooses whether to replace their
question, which clears the existing confirmation. Existing assistant entitlement,
history, evidence and explicit sharing gates still apply.

Hosted acceptance: verify supported and unsupported browsers, microphone denied,
missing language pack, cancellation, expired session, workspace switching, stale
callbacks, keyboard access and physical device dictation. Do not speak real
customer or staff personal information during acceptance. This feature does not
add native voice capture, automatic temperature logging or a provider connection.

Reference: https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
