# Offline Telugu verification

## What is on the phone
- **Hearing:** Vosk `vosk-model-small-te-0.42` (Alpha Cephei, Apache-2.0). Zip 58 MB, SHA-256 `3e77b05b…af09497`
  checked by `scripts/fetch-telugu-model.sh`. Unpacked into app storage on first use: 122 MB. APK grew from 95 MB to
  about 164 MB (arm64 only).
- Its published word error rate is high (87.9 % on Fleurs). It is used in two ways:
  - with a short list of help words (grammar), which is robust;
  - free-form, which checks the sentence around a help word.
- **Speaking:** Android's own text-to-speech. Telugu speaks offline only if the phone has the offline Telugu voice
  installed. The app chooses a local voice when there is no network. It can't bundle Google's voice data; the
  Offline screen opens the installer.
- **Hindi and English hearing** use the phone's recogniser. Offline needs the phone's language pack; the Offline
  screen shows each pack's state and can start the download.

## Results

| Check | Result | Evidence |
|---|---|---|
| Model licence allows bundling | PASS | Apache-2.0 |
| All help words are in the model's vocabulary | PASS | Checked in Python against the model (one word, తాగుదామా, removed) |
| Telugu decoding on the Mac, synthetic voice | PARTIAL | See SAKHI_SPEECH_ACCURACY_REPORT.md |
| Model loads and listens on the phone, airplane mode | NOT TESTED | Pending (see REAL_DEVICE_TEST_REPORT.md) |
| Telugu speaking offline on the phone | NOT TESTED | Pending |
| Hindi / English offline on the phone | NOT TESTED | Pending |

## Storage
About 122 MB of app storage for the Telugu model, plus about 70 MB of APK growth.
