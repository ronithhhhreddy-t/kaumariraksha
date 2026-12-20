# Sakhi AI test report

Sakhi runs on the phone. No third-party AI service is used, and the optional cloud writer is switched off.

| Check | Result |
|---|---|
| Core tests | 637 of 637 |
| Scenarios / three hold-out sets | 169/170, 39/40, 32/32, 63/64. The misses are friendly replies to cricket and weather |
| Answers grounded in the library | 48/48 |
| Maternal danger signs | 20/20 |

Only the first hold-out set caught a fault in today's work (see below), so these sets are no longer fully independent.

**Wrong answers found by talking to her, now fixed**
- Unpaid salary (Telugu) was answered with newborn warning signs.
- "Can't sleep" (Hindi) was answered with baby warning signs.
- "What shall I cook" (Telugu) was answered with today's date.
- "Can my boss fire me because I am pregnant" got "I don't know".
- "I am not pregnant" and "my baby is sleeping" raised a danger alarm, and "not pregnant" was remembered as pregnant.
- Swollen legs and face in pregnancy (Telugu) cited fever and bleeding instead of swelling.
- A law source showed a "checked" date that nobody had recorded checking. The date is gone.

**Limits**
- She matches questions to checked entries and prepared replies. She is not a general chatbot and will still miss some questions. Known: "my daughter is crying" gets a generic child-safety answer.
- In Telugu and Hindi a plain sentence about a pregnancy or baby can still raise a warning. This is deliberate: a shorter word list missed a real danger sign.
- Legal and medical text needs professional review.
- Speech without internet: Hindi and English on this phone; Telugu speech needs internet. Typing works in all three.
