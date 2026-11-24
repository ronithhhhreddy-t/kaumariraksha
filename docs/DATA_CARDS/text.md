# Data card — text models
- **Source**: templates written for this project in English, Telugu, Hindi and romanised Tenglish / Hinglish
  (ml/text/data.ts), based on public guidance: I4C / cybercrime.gov.in advisories, RBI “never share OTP” notices,
  the MCP card danger signs. Hard negatives: real-style bank OTP / delivery / family messages (invented).
- **No personal data, no scraped messages.** Slot fillers are generic (banks, couriers, amounts).
- **Splits**: every 4th template per class is held out for test (test sentences come from templates the model
  never saw), plus hand-written scenarios.
- **Gaps**: small, template-like; weak Telugu / Hindi variety. Next: licensed public SMS spam sets and
  annotated, consented real messages.
