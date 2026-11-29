# Framework checklist

Checkpoints per yardstick. Article references are to Regulation (EU) 2016/679 (GDPR) and
Regulation (EU) 2024/1689 (AI Act). Verify the current text and application dates before relying on
a provision for a compliance decision.

## 1. Cavoukian's 7 Foundational Principles

| Principle | Checkpoints in code and product |
|---|---|
| 1. Proactive not reactive, preventative not remedial | Privacy review is part of the definition of done for features that touch personal data. Threats are listed before building, not after an incident. |
| 2. Privacy as the default setting | New accounts start with the most private settings. Sharing, public profiles, analytics and marketing are off until the user turns them on. |
| 3. Privacy embedded into design | Access control lives in the data layer (RLS, rules), not only in the UI. Sensitive fields are separated or encrypted. |
| 4. Full functionality, positive-sum | Privacy measures do not break the feature. Declining optional consent still leaves a working product. |
| 5. End-to-end security, full lifecycle protection | Data is protected in transit and at rest, has a retention period, and is deleted at the end, including backups and processors where possible. |
| 6. Visibility and transparency | The privacy notice matches what the code actually does. Users can see what is stored about them (export). |
| 7. Respect for user privacy | Clear choices, easy withdrawal of consent, easy account deletion, no dark patterns. |

## 2. GDPR

### Principles (Art. 5)
- [ ] **Purpose limitation (5(1)(b))**: each data item has a documented purpose, and is not reused for an incompatible purpose.
- [ ] **Data minimisation (5(1)(c))**: no field is collected "just in case". Optional fields are really optional.
- [ ] **Accuracy (5(1)(d))**: users can correct their data.
- [ ] **Storage limitation (5(1)(e))**: retention periods exist and are enforced by a job, not only documented.
- [ ] **Integrity and confidentiality (5(1)(f))**: see Art. 32.

### Lawful basis and consent (Art. 6, 7)
- [ ] Every processing purpose has a lawful basis. Contract performance is not a catch-all for analytics or marketing.
- [ ] Consent is specific, informed, freely given and as easy to withdraw as to give (Art. 7(3)).
- [ ] Consent is recorded with version and timestamp, so it can be demonstrated (Art. 7(1)).
- [ ] Cookies and similar storage that are not strictly necessary need prior consent under the ePrivacy
      rules (Art. 5(3) of Directive 2002/58/EC, implemented nationally, in Germany § 25 TDDDG). This applies
      independently of the GDPR lawful basis.

### Special categories (Art. 9)
- [ ] Health, biometric, genetic, sexual life or orientation, religious, political, ethnic data has an Art. 9(2)
      exception, usually explicit consent, collected separately from the general terms.
- [ ] Such data is owner-only, never used for analytics or AI without its own basis, and not visible to admins by default.

### Data subject rights (Art. 12 to 22)
- [ ] Access and portability (Art. 15, 20): an export covering every table with personal data, in a machine-readable format.
- [ ] Rectification (Art. 16) and erasure (Art. 17): account deletion in the product that removes or anonymises all rows,
      storage objects and processor copies where possible.
- [ ] Objection (Art. 21): processing based on legitimate interest (for example product analytics) can be objected to,
      and the objection is honoured in every pipeline.
- [ ] Automated decisions with legal or similarly significant effect (Art. 22) are either absent or have human review.

### By design and by default (Art. 25)
- [ ] 25(1): technical measures (pseudonymisation, minimisation, access control) were chosen at design time.
- [ ] 25(2): by default only the data necessary for each purpose is processed, and data is not made accessible
      to an indefinite number of people without the user's intervention.

### Processors and transfers (Art. 28, Chapter V)
- [ ] Every third-party service that processes personal data on your behalf has a data processing agreement.
- [ ] Transfers outside the EEA rest on an adequacy decision (for the US: certification under the EU-US Data Privacy
      Framework) or on standard contractual clauses with a transfer assessment.
- [ ] The privacy notice lists recipients and transfers.

### Security of processing (Art. 32)
- [ ] Access control enforced server-side. Encryption in transit. Encryption at rest for sensitive data.
- [ ] Secrets are not in the repo or the client bundle.
- [ ] Logs and error tracking do not contain personal data beyond what is needed, and are retained only briefly.
- [ ] A process exists for breaches (Art. 33, 34: notify the authority within 72 hours where required).

### Impact assessment (Art. 35)
- [ ] A DPIA is considered for large-scale special-category data, systematic monitoring, or innovative profiling.

## 3. EU AI Act (Regulation (EU) 2024/1689)

- [ ] **Art. 50(1)**: an AI system that interacts directly with people tells them they are interacting with an AI,
      unless it is obvious from the context.
- [ ] **Art. 50(2)**: providers of systems that generate synthetic audio, image, video or text mark the output in a
      machine-readable way where the article requires it. Check whether your role is provider or deployer.
- [ ] **Art. 50(4)**: deployers disclose deep fakes, and AI-generated text published to inform the public on matters
      of public interest, unless an exception applies.
- [ ] **Art. 14** human oversight is mandatory for **high-risk** systems (Annex III). For other systems, treat
      editable, clearly labelled AI suggestions as good practice under GDPR transparency and fairness.
- [ ] Personal data sent to an AI provider: lawful basis, processor agreement, transfer mechanism, and whether the
      provider may use it for training (opt out where possible).
- [ ] No special-category data in prompts without its own Art. 9 basis.

## 4. OWASP basics (Top 10 categories most relevant to privacy)

- [ ] **A01 Broken access control**: every read and write of personal data is authorised server-side. IDOR checks
      on every route with an id parameter.
- [ ] **A02 Cryptographic failures**: TLS everywhere, sensitive data encrypted at rest, no home-made crypto.
- [ ] **A03 Injection**: parameterised queries, no string-built SQL, output encoding for HTML.
- [ ] **A05 Security misconfiguration**: security headers, no debug endpoints in production, default credentials gone.
- [ ] **A07 Identification and authentication failures**: token validation through the auth service, expiring reset links.
- [ ] **A08 Software and data integrity failures**: webhook signatures verified on the raw body.
- [ ] **A09 Security logging and monitoring failures**: security events logged, without personal data in the payload.
