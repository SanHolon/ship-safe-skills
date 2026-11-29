---
name: app-store-review-prep
description: Prepares an iOS App Store submission so it passes review the first time, with a focus on hybrid apps (Capacitor, Ionic, React Native) that sell in-app purchases. Checks the reviewer rules that cause most rejections (account deletion, optional personal data, IAP visible to any new account, login options, user-generated content, purpose strings, background modes, incentives), the build and upload pitfalls, the IAP states in App Store Connect, review notes, and how to handle a rejection fast. Use for "submit to the App Store", "prepare the iOS release", "Apple rejected my app", "guideline 2.1(b)", "5.1.1", "review notes", "my IAPs don't show for the reviewer", or before every iOS submission.
---

# App Store Review Prep

Every rejection costs days, not hours. After a rejection Apple often reviews more thoroughly, and the
next round can take longer than the ones before. Most rejections are known rules that could have been
checked before building. This skill turns them into checklists for three moments: while designing a
feature, before uploading, and in App Store Connect.

Guideline numbers below follow the App Review Guidelines as of late 2026. Check
https://developer.apple.com/app-store/review/guidelines/ when a rule decides a design question.

## What reviewers actually do

- **They often ignore the demo login.** Expect the reviewer to create a fresh account with their own
  Apple ID (Sign in with Apple) and buy in the sandbox. Anything visible only to certain accounts, they
  will not see.
- **They test on iPad.** If the app's device family includes iPad (`TARGETED_DEVICE_FAMILY = "1,2"`),
  every flow must work there, including the store.
- **They write in English.** Write review notes and Resolution Center replies in English.

## 1. While designing a feature (reviewer rules)

These belong in the feature design, not in the submission. Full reasoning in `references/reviewer-rules.md`.

- [ ] **5.1.1(v) No mandatory personal data** the app does not strictly need. Example: birth date optional,
      minimum age confirmed by a terms checkbox.
- [ ] **5.1.1(v) Account deletion inside the app**, plus a public web page describing it.
- [ ] **2.1(b) The store never depends on the account.** Every account sees every IAP product, including a brand
      new sandbox account. Gate nothing by account flags, feature toggles or allowlists.
- [ ] **3.1.1 Digital goods only through IAP.** No link or hint to buying on the web inside the iOS app
      (outside the storefront-specific exceptions Apple allows, which need their own entitlement).
- [ ] **4.8 Login services.** If you offer a third-party login such as Google, also offer an equivalent option that
      limits data to name and email, lets users hide their email, and does not track for ads without consent.
      Sign in with Apple meets this.
- [ ] **1.2 User-generated content** (friends, shared lists, chat, AI-generated content): a filter before posting,
      reporting, blocking, and published contact information.
- [ ] **Purpose strings only for APIs you use.** Every `NS…UsageDescription` in `Info.plist` needs a feature that
      triggers it. When a plugin is added its string comes with it, and when it goes, the string goes.
- [ ] **2.5.4 Background modes only when used**, with a visible feature for each and a sentence in the review notes.
- [ ] **Ratings only through the system prompt (5.6.1).** No custom pre-prompt, no reward for ratings or reviews.
      Do not force store actions to unlock anything (3.2.2(x)). Manipulating reviews or referrals is prohibited (5.6.3).
- [ ] **Referral rewards, conservatively.** Rewarding the invited person for installing or signing up is a frequent
      rejection risk. A pattern that passes: only the inviting user is rewarded, after the invitee has been active on
      several days. Explain it in the review notes.
- [ ] **App Privacy answers and the privacy manifest** match each other and the privacy policy. New data type, new
      provider or data sent to an AI service: update both before submitting.
- [ ] **Age rating** re-checked when you add random paid rewards, chat, ads, or users under 16.

## 2. Before uploading (build checks)

Details in `references/build-checklist.md`.

- [ ] Build number above the highest one ever uploaded (App Store Connect knows builds the repo never saw).
      Marketing version identical across iOS, Android and web if you show one version everywhere.
- [ ] iOS built from the **same commit** as the Android release, otherwise the same version number has different content.
- [ ] Correct scheme in Xcode (the app, not a widget or extension target that sorts first alphabetically).
- [ ] After archiving, read `CFBundleVersion` from the archive. Export tools can silently package an old archive.
- [ ] Launch smoke test: start the archived build in the simulator on every installed iOS version from the
      deployment target up, and on an iPad. A missing scene delegate or plugin mismatch can crash at launch on a new iOS.
- [ ] When Xcode changed since the last release, also start the TestFlight build on a real device with the newest iOS.
- [ ] **Validate App** in the Organizer before **Distribute**. Validation catches privacy manifest errors.
- [ ] Click through the TestFlight build on iPhone **and** iPad: new account via Sign in with Apple, open the store,
      buy one product in the sandbox.

## 3. Submitting in App Store Connect

- [ ] New version with the marketing version of the build. Select the build.
- [ ] **Attach new IAP products to the version** in its "In-App Purchases" section. A product never submitted with a
      version is not reviewed.
- [ ] After submitting, every attached product shows **Waiting for Review**. **Withdrawing a submission (for example to
      swap the build) sets all attached IAPs to Developer Rejected.** They must be attached again. The reviewer will
      not notice, because the sandbox serves unapproved products too, so the app can go live without them.
- [ ] "What's New" short, without announcing future features.
- [ ] Review notes from `references/review-notes-template.md`, updated for this build. A sentence that is no longer
      true is itself a rejection reason (2.3).
- [ ] Release set to **manual**, so you decide when the version appears.
- [ ] For updates turn on **phased release** (7 days, can be paused).
- [ ] A submission that fixes a rejection contains no new features. Every change is new surface for the next round.

## 4. When rejected

1. Read the whole Resolution Center message: guideline, device, version reviewed.
2. Find the cause, do not guess. Turn the fix into a guard (a test or a build check that makes the mistake impossible),
   not only a note in the docs.
3. **Misunderstanding** (the feature exists, the reviewer did not find it): reply in the Resolution Center in English
   with the path and a screenshot. No new build needed, this is the fastest round.
4. **Code needed:** upload a new build, swap it in the same submission (then re-attach the IAPs, see section 3), and
   say briefly what changed.
5. Expedited review only for critical bugs in a released version, such as a crash. Not for a preferred date.

## 5. After approval

- [ ] Before releasing: every IAP product is **Approved**. A product on Developer Rejected or Waiting for Review means
      the app goes live without it.
- [ ] Release (if manual), watch crash reporting.
- [ ] Make one real purchase with an account that is not a sandbox or tester account. Sandbox accounts see products
      even when the live store does not serve them, so they cannot prove this.
- [ ] First public release: switch any update links from TestFlight (`itms-beta://`) to the App Store URL, and set
      the App Store id wherever your web campaigns or smart banners need it.
- [ ] After a full rollout raise your recommended or minimum build numbers if your app has an update gate.

## 6. Keep the checklist alive

Every new rejection, reviewer rule or upload pitfall goes into the project's copy of this checklist, in the same
commit as the fix. Keep an incident log of rejections with date, guideline, cause and the guard that now prevents it.

## Reference files

| File | When to read |
|---|---|
| `references/reviewer-rules.md` | Section 1, the reasoning and typical fixes per rule |
| `references/build-checklist.md` | Section 2, commands and checks for Capacitor and Xcode |
| `references/review-notes-template.md` | Section 3, a template for the review notes |
