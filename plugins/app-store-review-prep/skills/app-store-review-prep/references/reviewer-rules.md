# Reviewer rules: reasoning and typical fixes

Numbers refer to the App Review Guidelines. Re-check the current text before relying on a rule.

## 2.1(b) In-app purchases complete, visible to the reviewer, functional

**Typical rejection:** "We were unable to locate the in-app purchases in your app" or "IAP products did not display".
**Usual cause:** products are shown only to some accounts (beta flag, allowlist, a feature toggle, a store that loads
after onboarding), or the store requests products that are not attached to the submitted version.
**Fix:** every account, including a brand new sandbox account created with Sign in with Apple, sees every product.
Decide how sandbox purchases are treated in your backend (credit them, but exclude them from revenue metrics). If a
configured product cannot be reached, explain why in the review notes.

## 2.3 Accurate metadata

Review notes, screenshots and descriptions must match the build. Describe new features specifically in the notes.
An outdated sentence in the notes can be the rejection reason.

## 2.5.4 Background services

Only declare background modes the app uses for their intended purpose (audio, location, VoIP, task completion,
remote notifications and so on). A mode added by a plugin "just in case" invites questions. Remove it or ship the
visible feature and explain it.

## 3.1.1 In-app purchase

Features, content and virtual currency are unlocked through IAP. No license keys, QR codes or links that unlock
digital content bought elsewhere. Hybrid apps that share code with a web shop must hide web checkout and any hint to
it in the iOS build, unless you use an Apple-approved exception with its entitlement in the eligible storefronts.

## 3.2.2(x) and 5.6 Ratings, reviews and referrals

Do not force users to rate, review or download other apps to use the app (3.2.2(x)). Prompt for ratings only with
the system review API (5.6.1), without a custom pre-prompt. Manipulating reviews or referrals is prohibited (5.6.3),
so never reward ratings. For referral programmes the conservative pattern is: reward only the inviting user, and only
after the invited user has been genuinely active. State it in the review notes.

## 4.8 Login services

If the primary sign-in is a third-party or social login, offer an equivalent option that limits data collection to
name and email, allows hiding the email, and does not collect interactions for advertising without consent. Sign in
with Apple satisfies this. Make it at least as prominent as the other providers.

## 5.1.1(v) Account sign-in and deletion

Apps without significant account-based features should work without login. If accounts can be created, deletion
must be possible in the app (not only by email). Do not require personal data that is not directly relevant to the
core function or legally required. A birth date for an age check is usually replaceable by an age confirmation.

## 1.2 User-generated content

Social features, shared content and AI-generated content need a filter before posting, reporting with timely
responses, blocking, and published contact information. Mention where to find report and block in the review notes.

## Privacy manifest and App Privacy

The privacy manifest (`PrivacyInfo.xcprivacy`) must declare required-reason APIs used by your code and your SDKs.
App Privacy answers in App Store Connect must match the manifest and the privacy policy. Third-party SDKs bring their
own manifests. Validate the archive in Xcode to catch errors before upload.

## Purpose strings

Each `NS…UsageDescription` explains the concrete use ("to scan barcodes of grocery items"). A string for an API the
app never calls is a common question from review and a privacy smell.
