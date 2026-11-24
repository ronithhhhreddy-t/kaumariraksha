# Data verification — 24 Nov 2026 (second pass the same day)

The data packs were checked against **official government pages only**, as guide §11 and §16 require.
Every data file now records its sources and the date each item was checked. Anything not listed under
"Verified" below is still **unverified** and is marked as such in the data.

How the checks were done:
- Many official hosts refused the automated fetch tool (403, TLS or DNS errors), so most pages were read in a normal browser.
- OpenStreetMap was used only to cross-check one pin. It is not treated as an official source.

| File | Where the verification is recorded |
|---|---|
| `helplines.js` | Each number carries `verified`, `source` and `verified_on`. |
| `schemes.js` | Each scheme carries `link`, `sources`, `verified` (`true` / `'partial'` / `false`), `unverified` and `verified_on`. `LAST_REVIEWED` is `24 Nov 2026`. |
| `legal-kb.js` | Each entry carries `verified`, `source` and `verified_on`, plus a `note` for partial checks. |
| `health.js` | `VACCINE_SOURCE` and `DANGER_SIGNS_SOURCE`, each with sources, the check date and the items flagged for review. |
| `help-points.js` | `verified`, `source` and `verified_on` on the confirmed entry. Every other entry's `source` says why it is unverified, and that text is shown in the map popup. |

## Helplines

| Number | Verified | Source |
|---|---|---|
| 112 | ✅ | https://missionshakti.wcd.gov.in/ (header lists "For Emergency : 112"). The AP WDCW page also says 181 connects callers to 112 (ERSS). |
| 181 | ✅ | https://missionshakti.wcd.gov.in/about ("dedicated 24 hours helpline by a national toll-free number"). https://wdcw.ap.gov.in/Schemes/Shakthi also confirms it. |
| 1098 | ✅ | https://missionshakti.wcd.gov.in/ (listed as "CHL : 1098") |
| 1930 | ✅ | https://cybercrime.gov.in/home ("victim of financial cyber fraud can dial helpline number 1930") |
| 14416 | ✅ | https://telemanas.mohfw.gov.in/home (14416 or 1-800 891 4416) |
| 15100 | ✅ | https://nalsa.gov.in/womens-assistance/ ("Toll-free National Legal Aid Helpline") |
| 108 | ✅ | PIB, 6 Jun 2026 (https://www.pib.gov.in/PressReleasePage.aspx?PRID=2269699&reg=3&lang=1): "Dial 108 and Dial 102 operate across 35 states and union territories". 108 handles medical emergencies, and 102 covers pregnant women and children under JSSK. PIB, 8 Aug 2023 (https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=1946710&reg=3&lang=2) calls 108/102 a "centralised toll-free number". The NHM ambulance page still errors, and the NHM guideline PDF is 27 MB, so it was not needed. |

## Legal sections (India Code, now at https://indiacode.gov.in/)

For each section below, the section number and heading on India Code match the knowledge-base entry:

| Act | Sections checked |
|---|---|
| BNS 2023 | s.74, 75, 77, 78, 79, 80, 85, 86 |
| BNSS 2023 | s.173 |
| BSA 2023 | s.63 |
| PWDVA 2005 | s.3, 9, 12, 17. Also s.18, 19, 20 (listed on the AP WDCW page). |
| POSH 2013 | s.2 ("Definitions"), 4, 6, 9 |
| POCSO 2012 | s.19, 21 |
| IT Act 2000 | s.66C, 66D, 66E, 67, 67A |
| Dowry Prohibition Act 1961 | s.3, 4 |
| Prohibition of Child Marriage Act 2006 | s.3, 13, 16 |
| Legal Services Authorities Act 1987 | s.12 |

Partly checked: **POSH s.2(n)**. India Code confirms that s.2 is "Definitions", but its item page doesn't show clause letters, so clause (n) itself isn't confirmed. Every other knowledge-base entry is now `verified: true`.

The plain-language summaries still need a lawyer's review (guide §16).

## Schemes

### Central schemes

| Scheme | Status | Official source | Corrections made / still unconfirmed |
|---|---|---|---|
| PMMVY | ✅ | https://pmmvy.wcd.gov.in/Home/FrequentlyAskedQuestions, plus PIB (MWCD), 19 Mar 2025: https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2112761&reg=48&lang=2 | Text rewritten from the FAQ: the instalment split (₹3,000 + ₹2,000), the ₹6,000 one-time amount for a second-child girl, the eligibility list, age 18y 7m – 55y, the 270-day window and documents. The government / PSU exclusion is now **confirmed**: PIB says the NFSA entitlement behind PMMVY (the PMMVY Rules 2022 are made under NFSA s.39) excludes women "in regular employment with the Central Government or State Government or Public Sector Undertaking", and those receiving similar benefits under any law. `rule()` returns "no" again, and the test was updated. |
| JSY | partial | https://nhm.gov.in/index1.php?lang=1&level=3&sublinkid=841&lid=309 | AP and TS count as High Performing States, where the scheme covers BPL / SC / ST mothers. Mother's package: ₹700 rural, ₹600 urban. **Unconfirmed:** documents and how the cash is paid. |
| JSSK | ✅ | https://nhm.gov.in/index1.php?lang=1&level=3&sublinkid=842&lid=308, plus the two PIB releases on 108/102 | Added free diet (3 days normal / 7 days C-section) and cover for complications. The "Dial 102" transport step is restored now that PIB confirms it. |
| PMSMA | ✅ | https://pmsma.mohfw.gov.in/ | Providers are OBGY specialists, physicians or radiologists at designated facilities. Helpline: 1800-180-1104. |
| SSY | partial | https://www.nsiindia.gov.in/InternalPage.aspx?Id_Pk=89 | Replaced "two daughters per family" with "one account per girl". Added 21-year maturity and tax-free interest. **Unconfirmed:** the KYC document list. |
| Poshan 2.0 | partial | https://wdcw.ap.gov.in/Schemes/Saksham (AP implementation) | NFSA entitlements: pregnant women, mothers up to 6 months after birth, and children 6m–6y. Added AP ration contents. **Unconfirmed:** registration documents. |
| One Stop Centre / 181 | ✅ | https://missionshakti.wcd.gov.in/, https://wdcw.ap.gov.in/Schemes/Shakthi | Shelter for up to 5 days, and children up to 12 can stay. 181 is 24-hour. Added the Visakhapatnam OSC address. |
| NALSA | ✅ | https://nalsa.gov.in/legal-aid/ | Women qualify whatever their income; children up to 18. Decision within 7 days. Online applications at scourtapp.nic.in/lsams. |
| Mission Vatsalya | partial | https://wdcw.ap.gov.in/Schemes/Vatsalya | ₹4,000 per child per month. Family income limit: ₹72,000 rural / ₹96,000 elsewhere. Six eligibility categories. **Unconfirmed:** documents. |
| PMUY | ✅ | https://www.pmuy.gov.in/about.html, https://www.pmuy.gov.in/ujjwala2.html | Woman aged 18+, no other LPG connection in the household, free first refill and stove. Full document list. |
| Stand-Up India | partial | https://www.standupmitra.in/Home/SUISchemes | Added 85% of project cost, 7-year repayment and 18-month moratorium. **Unconfirmed:** whether the scheme is still open (no end date shown on the site). |
| PM-JAY | partial | PIB backgrounder, 1 Nov 2025: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2185049&reg=3&lang=2. PIB Cabinet release, 11 Sep 2024: https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=2053883&reg=48&lang=2 | Up to ₹5 lakh per family per year for secondary and tertiary care and hospitalisation. Cashless at empanelled government and private hospitals. For enrolled socio-economically deprived families, plus everyone aged 70+ whatever their income. The text is rewritten. **Unconfirmed:** the document list and card-enrolment steps, because pmjay.gov.in refused the connection and nha.gov.in rendered blank. |

### State schemes (added from official state government pages only)

| Scheme | Status | Official source |
|---|---|---|
| Telangana · Arogya Lakshmi (one full meal a day for pregnant and breastfeeding women at the Anganwadi) | ✅ | https://wdcw.tg.nic.in/Arogya_Lakshmi |
| Telangana · Kalyana Lakshmi / Shaadi Mubarak (one-time ₹1,00,116 at marriage; income limits) | partial (full document list unconfirmed) | https://telanganaepass.cgg.gov.in/KalyanaLakshmiLinks.do, https://telanganaepass.cgg.gov.in/SchemesPolicies.do |
| Andhra Pradesh · Domestic Violence Cells & Protection Officers | ✅ | https://wdcw.ap.gov.in/Schemes/Shakthi |
| Andhra Pradesh · Relief & Rehabilitation Fund for victims | partial (amounts come from G.O.s dated 2003–2015; whether they are still current is unconfirmed) | https://wdcw.ap.gov.in/Schemes/Shakthi |

Not added:
- **Thalliki Vandanam (AP):** it was found only on news and third-party sites, never on an official AP page.
- **Mahalakshmi (TS):** no official page was checked.

The new state schemes show as "no" for users in other states. `tests/logic.test.js` covers this, and also checks that every scheme carries a link and a verification date.

## Health

### `VACCINE_VISITS`

Compared with two official sources:
- The PIB backgrounder "Celebrating the Power of Vaccines", 17 Mar 2026: https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/mar/doc2026320830601.pdf
- The NHM National Immunization Schedule PDF: https://nhm.gov.in/New_Updates_2018/NHM_Components/Immunization/report/National_%20Immunization_Schedule.pdf

What matches:
- Birth, 6 weeks, 10 weeks, 14 weeks, 16–24 months, 5–6 years, 10 years and 16 years all match.
- JE is given in endemic districts only, as the app says.
- Vitamin A matches the NHM PDF: the 1st dose at 9 months with MR, then the 2nd to 9th doses from 16–18 months, every 6 months up to age 5.

What changed:
- The 9-month visit label is now "9–12 months", matching the official tables. Its due date is unchanged.

**Flagged for a health professional (left unchanged; listed in `VACCINE_SOURCE.review`):**
1. **`fIPV-3` at 9–12 months:** it is not in either official table. Only a news report mentions a third fIPV dose.
2. **HPV vaccine for 14-year-old girls:** a national campaign launched on 28 Feb 2026, per PIB. It is not in the app's list.

### `DANGER_SIGNS`

**Checked against the official MCP card** (`DANGER_SIGNS_SOURCE.verified: 'partial'`). The card is the Mother and Child Protection Card of MoHFW and MWCD, NHM copy: `MCP_Card_English_version.pdf`, 14,451,892 bytes, last modified 31 Jul 2020, from https://nhm.gov.in/New_Updates_2018/NHM_Components/Immunization/Guildelines_for_immunization/MCP_Card_English_version.pdf. It was downloaded with the user's approval. The danger signs are on these pages:
- **Pregnancy danger signs:** page 4 ("take the pregnant woman to the hospital immediately").
- **Newborn danger signs:** page 28 ("Neonatal Care — Danger signs").
- **Newborn items the ANM checks:** page 5.

| Card sign | App entry | Change |
|---|---|---|
| Bleeding during pregnancy; excessive bleeding during or after delivery | `p-bleed` | The text was "Heavy bleeding from the vagina". It now says **any** bleeding in pregnancy, or heavy bleeding during or after delivery, as on the card. |
| Severe anaemia with or without breathlessness | **`p-anaemia` (new)** | Added. |
| High fever during pregnancy or within one month of delivery | `p-fever` | Added "within a month after delivery". |
| Headache, blurring of vision, fits and swelling all over the body | `p-head`, `p-fits`, `p-swell` | `p-swell` now says "all over the body, or of the face and hands". |
| Labour pain for more than 12 hours | **`p-labour` (new)** | Added. |
| Bursting of water bag without labour pains | `p-water` | Matches. |
| Sucking weakly or refuses to breastfeed | `n-feed` | Matches. |
| Unable to cry, or difficulty in breathing | **`n-cry` (new)**, `n-breath` | "Unable to cry" added. |
| Yellow palms and soles | `n-yellow` | Matches. |
| Fever or cold to touch | `n-temp` | Matches. |
| Blood in stools, or convulsions | **`n-stool` (new)**, `n-fits` | "Blood in stool" added. |
| Lethargic or unconscious | `n-floppy` | Matches. |

**Kept but flagged for a health professional** (listed in `DANGER_SIGNS_SOURCE.review`):
- `p-pain` (severe belly pain) and `p-move` (baby moving less) are not among the card's danger signs. The card records fetal movement only at check-ups.
- For `n-breath`, the "60 or more a minute" threshold isn't on the card, which says "difficulty in breathing".
- `n-chest` and `n-cord` appear on the card only as items the ANM checks (page 5), not in the family danger-sign box.
- The Telugu and Hindi text of the new and changed entries is my own translation and needs review.

The card's immunisation pages are also consistent with `VACCINE_SOURCE.review`. They show IPV-1 and IPV-2 only (no third fIPV dose), Vitamin A-1 at 9 months, then Vitamin A-2 to A-9 up to 5 years. The card is older than the current schedule, though: it still prints TT, not Td, at 10 and 16 years.

`tests/logic.test.js` now checks that typed phrases find the new signs.

## Help points (`src/data/help-points.js`)

| Entry | Status | Notes |
|---|---|---|
| `osc-kgh` | ✅ name, address and hours | The Mission Shakti directory (https://missionshakti.wcd.gov.in/directory, "OSC – Centre Administrator", Andhra Pradesh) lists "Sakhi One Stop Centre, King George Hospital, Near Pediatric Ward, Maharanipeta, Visakhapatnam 530002", with contact via 181. The pin is about 270 m from the KGH campus centre on OpenStreetMap, so it falls inside the campus. **Hours are confirmed:** Mission Shakti's OSC booking page (https://missionshakti.wcd.gov.in/appointmentBooking) says "OSCs are operational 24x7x365 days", so the entry now has `hours_verified: true`. The directory itself lists no hours. |
| `osc-paderu`, `osc-anakapalli` (new) | ❌ pin | Added from the Mission Shakti directory. Paderu: GGH, Sundruputtu village, Paderu mandal, ASR district. Anakapalli: Ramunaidu colony, near NTR hospital. Both are open 24×7, as all OSCs are. The pins are the OpenStreetMap locations of GGH Paderu and NTR Government Hospital, Anakapalli. They have not been checked against these addresses, so both are `verified: false`. |
| `cp-ara` | ❌ pin | The AP Police station list (https://citizen.appolice.gov.in/our-organization/police-stations) confirms an "Araku" police station: Araku Circle, Paderu SDPO, Alluri Sitharama Raju district. The entry is renamed from "outpost" to "Police station · Araku" and its type changed to `police`. The pin is not checked, and OpenStreetMap has no entry for it. |
| `pol-dwk`, `pol-gaj`, `pol-air` | ❌ pin | The official list of 32 Visakhapatnam Commissionerate stations has Dwaraka (ACP Dwaraka Sub-Division), Gajuwaka (ACP South) and Airport (ACP West). The entries are renamed to these stations; "Airport" was an "outpost" before. The list gives no addresses, so the pins can't be checked against an official source. **Gajuwaka's** demo pin was about 2 km from the station's OpenStreetMap location, so it was moved there (17.6840, 83.1933). OpenStreetMap has no entry for Dwaraka or Airport. vizagcitypolice.gov.in still doesn't load. |
| `pol-mvp`, `pol-mdw` | ❌ | The official list has **no station named for MVP Colony or Madhurawada**. Which station covers each area isn't stated, so these stay as demo pins. The list also has a women's police station, "Mahila UPS, Visakhapatnam". It isn't added because its location isn't known. |
| GVMC night shelters, women's shelter | ❌ | No shelter list was found on gvmc.gov.in. |
| Hospitals / UHCs / CHC / Area hospital | ❌ | No official facility list with addresses was found. visakhapatnam.ap.gov.in lists only KGH and private hospitals, and hmfw.ap.gov.in has an expired certificate. |
| Anganwadis | ❌ | These are generic entries with no specific centre named. |
| Check-posts (Ananthagiri, Tyda, Kothavalasa) | ❌ | No official list was found. |
| Safe spaces (pharmacies, petrol bunks) | ❌ | These are private businesses and cannot be verified from government sources. |
| Relief / cyclone shelters | ❌ | No official list was found. |

## Still to do

1. **Danger signs:** a health professional should review the flagged items in `DANGER_SIGNS_SOURCE.review` and the Telugu / Hindi wording of the new and changed signs.
2. **Help-point pins:** none of the following have addresses on an official list.
   - Police stations: Dwaraka, Gajuwaka, Airport and Araku.
   - The Paderu and Anakapalli One Stop Centres.
   - Shelters, health facilities and check-posts.

   Confirm them by phone with the offices, or with the district police or GVMC.
3. **MVP Colony and Madhurawada:** find out from Visakhapatnam City Police which stations cover these areas.
4. **PM-JAY:** check the document list and card-enrolment steps when pmjay.gov.in is reachable.
5. **POSH s.2(n):** confirm the clause letter from the Act's full text.
6. **Health decisions:** a health professional should decide on `fIPV-3` and HPV.
7. **Legal review:** a lawyer should review the legal-kb summaries.

Done in the second pass:
- 108 confirmed via PIB.
- PM-JAY's cover and eligibility confirmed via PIB.
- PMMVY government / PSU exclusion confirmed via PIB.
- BNS s.86, IT Act s.66C and PCMA s.3 confirmed on India Code.
- OSC 24×7 hours confirmed.
- Visakhapatnam police stations matched to the official list.
- Paderu and Anakapalli OSCs added.
- `DANGER_SIGNS` checked against the official MCP card, downloaded with the user's approval. Four card signs were added and three entries aligned with the card's wording.
