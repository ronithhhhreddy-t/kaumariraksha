// Stay Private (web): Tracker Scan, Phone Privacy Check, Hidden Camera Check, plus the "More" page that lists the
// whole menu as cards for the phone tab bar. Browsers cannot scan Bluetooth in the background or read the
// phone's magnetometer, so on the web Tracker Scan and the camera sweep are guides; the real scans are in the
// iPhone / Android app (apps/mobile). Nothing here pretends to have scanned anything.
import { html, icon, mount, on } from '../core/ui.js';
import { L } from '../core/i18n.js';
import * as store from '../core/store.js';
import { pageHead, ticks } from '../components/widgets.js';
import { NAV } from '../nav.js';
import { dial } from './shield-b.js';

const T = (en, te, hi) => ({ en, te, hi });
const TINT = { emergency: 'accent', travel: 'sky', private: 'info', support: 'ok', account: '', dashboard: '' };

/* ═════════════════════════ Stay Private overview ═════════════════════════ */
export const overview = {
  render(el, { route }) {
    const sec = NAV.find((g) => g.id === 'private');
    mount(el, html`<div class="page">
      ${pageHead(route)}
      <section class="card grad g-orchid roomy rise">
        <div class="hero-title">${L(T('Your privacy is your safety', 'మీ గోప్యతే మీ భద్రత', 'आपकी निजता ही आपकी सुरक्षा है'))}</div>
        <p class="small" style="opacity:.85;max-width:56ch">${L(T('Hidden trackers, spy apps and hidden cameras are common tools of stalking and abuse. These checks help you look for them calmly and tell you what to do if you find one.', 'దాచిన ట్రాకర్లు, స్పై యాప్‌లు, దాచిన కెమెరాలు వెంటాడటానికి వాడతారు. ఈ తనిఖీలు ప్రశాంతంగా చూడటానికి, దొరికితే ఏం చేయాలో చెప్తాయి.', 'छिपे ट्रैकर, जासूसी ऐप और छिपे कैमरे पीछा करने के आम तरीके हैं। ये जाँचें शांति से देखने और मिलने पर क्या करें, बताने में मदद करती हैं।'))}</p>
      </section>
      <div class="qa-grid rise">
        ${sec.items.map((i) => html`<a class="qa" href="${i.href}"><span class="tile info">${icon(i.icon)}</span><span><b>${L(i.label)}</b><small>${i.hint ? L(i.hint) : ''}</small></span></a>`)}
      </div>
    </div>`);
  },
};

/* ═════════════════════════ Tracker Scan (guide on the web) ═════════════════════════ */
export const trackerScan = {
  render(el, { route }) {
    mount(el, html`<div class="page">
      ${pageHead(route)}
      <div class="grid g-hero">
        <section class="card grad g-plum roomy stack rise">
          <span class="tile lg glass-tile">${icon('bluetooth-searching')}</span>
          <div class="hero-title">${L(T('Is a hidden tracker moving with you?', 'దాచిన ట్రాకర్ మీతో కదులుతోందా?', 'क्या कोई छिपा ट्रैकर आपके साथ चल रहा है?'))}</div>
          <p class="small" style="opacity:.85">${L(T('The MOTHER:001 phone app scans Bluetooth for AirTag, Tile, SmartTag, Chipolo and Google tags, and warns you only when one keeps appearing for 10+ minutes while you move. Browsers are not allowed to scan Bluetooth, so this page shows how to check with what your phone already has.', 'MOTHER:001 ఫోన్ యాప్ బ్లూటూత్‌లో AirTag, Tile, SmartTag ట్యాగ్‌లను వెతుకుతుంది. బ్రౌజర్‌లు బ్లూటూత్ స్కాన్ చేయలేవు, కాబట్టి మీ ఫోన్‌లో ఉన్నవాటితో ఎలా చూడాలో ఇక్కడ ఉంది.', 'MOTHER:001 फ़ोन ऐप ब्लूटूथ में AirTag, Tile, SmartTag टैग ढूँढता है। ब्राउज़र ब्लूटूथ स्कैन नहीं कर सकते, इसलिए यहाँ बताया है कि फ़ोन में जो है उससे कैसे जाँचें।'))}</p>
          <span class="tag tag-info">${L(T('Real scan: in the phone app', 'అసలు స్కాన్: ఫోన్ యాప్‌లో', 'असली स्कैन: फ़ोन ऐप में'))}</span>
        </section>
        <section class="card rise">
          <div class="card-head"><h2 class="card-title">${icon('smartphone')} iPhone</h2></div>
          <ol class="small ink2 steps-list">
            <li>${L(T('iPhone alerts you itself: "AirTag Found Moving With You". Keep it on: Settings → Privacy & Security → Location Services → System Services → Find My iPhone.', 'iPhone స్వయంగా "AirTag Found Moving With You" అని హెచ్చరిస్తుంది. Find My iPhone ఆన్‌లో ఉంచండి.', 'iPhone ख़ुद "AirTag Found Moving With You" अलर्ट देता है। Find My iPhone चालू रखें।'))}</li>
            <li>${L(T('Find My app → Me → Tracking Notifications: on. Bluetooth on, Airplane mode off.', 'Find My → Me → Tracking Notifications: ఆన్.', 'Find My → Me → Tracking Notifications: चालू।'))}</li>
            <li>${L(T('Got an alert? Tap it → Play Sound to find the tag, and "Learn about this AirTag" to see its serial number (keep a screenshot).', 'అలర్ట్ వస్తే: Play Sound నొక్కి ట్యాగ్ వెతకండి; సీరియల్ నంబర్ స్క్రీన్‌షాట్ తీయండి.', 'अलर्ट आए तो: Play Sound दबाकर टैग ढूँढें; सीरियल नंबर का स्क्रीनशॉट लें।'))}</li>
          </ol>
          <div class="card-head mt-4"><h2 class="card-title">${icon('smartphone')} Android</h2></div>
          <ol class="small ink2 steps-list">
            <li>${L(T('Settings → Safety & emergency → Unknown tracker alerts: on. Tap "Scan now" for a manual scan.', 'సెట్టింగ్స్ → Safety & emergency → Unknown tracker alerts: ఆన్. "Scan now" నొక్కండి.', 'सेटिंग्स → Safety & emergency → Unknown tracker alerts: चालू। "Scan now" दबाएँ।'))}</li>
            <li>${L(T('The MOTHER:001 Android app adds a live scan with "Watch while I travel".', 'MOTHER:001 Android యాప్ "ప్రయాణంలో గమనించు"తో లైవ్ స్కాన్ ఇస్తుంది.', 'MOTHER:001 Android ऐप "सफ़र में नज़र रखें" के साथ लाइव स्कैन देता है।'))}</li>
          </ol>
        </section>
      </div>
      <section class="card rise" style="border:1.5px solid var(--accent)">
        <div class="card-head"><h2 class="card-title" style="color:var(--accent)">${icon('triangle-alert')} ${L(T('If you find a tracker', 'ట్రాకర్ దొరికితే', 'अगर ट्रैकर मिले'))}</h2></div>
        <ol class="small ink2 steps-list">
          <li>${L(T('Go somewhere safe and public. Do not go home yet if you think someone is tracking you.', 'సురక్షితమైన, జనం ఉన్న చోటుకు వెళ్లండి. ఇంకా ఇంటికి వెళ్లకండి.', 'सुरक्षित, भीड़ वाली जगह जाएँ। अभी घर न जाएँ।'))}</li>
          <li>${L(T('Photograph it and its serial number before removing it; removing the battery stops it reporting your location.', 'తీసే ముందు ఫోటో, సీరియల్ నంబర్ తీయండి; బ్యాటరీ తీస్తే అది లొకేషన్ పంపదు.', 'हटाने से पहले फ़ोटो और सीरियल नंबर लें; बैटरी निकालने से लोकेशन नहीं जाएगी।'))}</li>
          <li>${L(T('Keep the evidence in the Vault and call 112 or the 181 women helpline. Stalking is a crime (BNS s.78).', 'సాక్ష్యం వాల్ట్‌లో ఉంచి 112 లేదా 181కి కాల్ చేయండి. వెంటాడటం నేరం (BNS 78).', 'सबूत वॉल्ट में रखें और 112 या 181 पर कॉल करें। पीछा करना अपराध है (BNS 78)।'))}</li>
        </ol>
        <div class="row wrap mt-3"><button class="btn btn-accent" data-call="112">${icon('phone-call')} 112</button><button class="btn btn-ghost" data-call="181">${icon('phone-call')} 181</button><a class="btn btn-ghost" href="#/vault">${icon('folder-lock')} ${L(T('Vault', 'వాల్ట్', 'वॉल्ट'))}</a></div>
      </section>
    </div>`);
    return on(el, 'click', '[data-call]', (e, b) => dial(b.dataset.call));
  },
};

/* ═════════════════════════ Phone Privacy Check ═════════════════════════ */
const CHECKS = {
  iphone: [
    [T('Run Apple Safety Check', 'Apple Safety Check చేయండి', 'Apple Safety Check चलाएँ'), T('Settings → Privacy & Security → Safety Check', 'సెట్టింగ్స్ → గోప్యత → Safety Check', 'सेटिंग्स → प्राइवेसी → Safety Check'), T('People or apps you did not choose that see your location, photos or notes.', 'మీరు ఎంచుకోని వ్యక్తులు/యాప్‌లు మీ లొకేషన్ చూస్తున్నాయా.', 'ऐसे लोग/ऐप जिन्हें आपने नहीं चुना पर लोकेशन देख रहे हैं।')],
    [T('Device management profiles', 'డివైస్ మేనేజ్‌మెంట్ ప్రొఫైల్స్', 'डिवाइस मैनेजमेंट प्रोफ़ाइल'), T('Settings → General → VPN & Device Management', 'సెట్టింగ్స్ → జనరల్ → VPN & Device Management', 'सेटिंग्स → जनरल → VPN और Device Management'), T('Any profile you did not install yourself.', 'మీరు ఇన్‌స్టాల్ చేయని ప్రొఫైల్.', 'कोई प्रोफ़ाइल जो आपने नहीं डाली।')],
    [T('Find My location sharing', 'Find My లొకేషన్ షేరింగ్', 'Find My लोकेशन शेयरिंग'), T('Find My app → People', 'Find My → People', 'Find My → People'), T('Anyone who sees your location that you did not choose.', 'మీరు ఎంచుకోకుండా మీ లొకేషన్ చూసేవారు.', 'कोई जो बिना मर्ज़ी आपकी लोकेशन देखे।')],
    [T('Devices on your Apple Account', 'Apple ఖాతాలో పరికరాలు', 'Apple अकाउंट पर डिवाइस'), T('Settings → your name → device list', 'సెట్టింగ్స్ → మీ పేరు → పరికరాలు', 'सेटिंग्स → आपका नाम → डिवाइस'), T('An iPad, Mac or phone that is not yours.', 'మీది కాని పరికరం.', 'कोई डिवाइस जो आपका नहीं।')],
  ],
  android: [
    [T('Apps you do not recognise', 'తెలియని యాప్‌లు', 'अनजान ऐप'), T('Settings → Apps → See all apps', 'సెట్టింగ్స్ → యాప్స్', 'सेटिंग्स → ऐप्स'), T('Names like "System Service" or "Sync" with no icon.', '"System Service", "Sync" వంటి పేర్లు.', '"System Service", "Sync" जैसे नाम।')],
    [T('Apps that can read your screen', 'స్క్రీన్ చదవగల యాప్‌లు', 'स्क्रीन पढ़ने वाले ऐप'), T('Settings → Accessibility → Installed apps', 'సెట్టింగ్స్ → Accessibility', 'सेटिंग्स → Accessibility'), T('Anything on that is not a screen reader or password manager you use.', 'మీరు వాడని ఏదైనా ఆన్‌లో ఉంటే.', 'कुछ भी चालू जो आप इस्तेमाल नहीं करतीं।')],
    [T('Device admin apps', 'డివైస్ అడ్మిన్ యాప్‌లు', 'डिवाइस एडमिन ऐप'), T('Settings → Security → Device admin apps', 'సెట్టింగ్స్ → Security → Device admin apps', 'सेटिंग्स → Security → Device admin apps'), T('Spy apps use this so they cannot be uninstalled.', 'స్పై యాప్‌లు దీన్ని వాడతాయి.', 'जासूसी ऐप इसका इस्तेमाल करते हैं।')],
    [T('Google account devices & location sharing', 'Google ఖాతా పరికరాలు & లొకేషన్ షేరింగ్', 'Google अकाउंट डिवाइस और लोकेशन शेयरिंग'), T('Google Account → Security → Your devices · Google Maps → Location sharing', 'Google Account → Security → Your devices · Maps → Location sharing', 'Google Account → Security → Your devices · Maps → Location sharing'), T('A device that is not yours, or sharing you did not choose.', 'మీది కాని పరికరం లేదా మీరు ఎంచుకోని షేరింగ్.', 'कोई डिवाइस जो आपका नहीं, या शेयरिंग जो आपने नहीं चुनी।')],
  ],
};
export const privacyCheck = {
  render(el, { route }) {
    let platform = /iphone|ipad/i.test(navigator.userAgent) ? 'iphone' : 'android';
    const draw = () => {
      const ans = store.get('privacyCheck') || {};
      const list = CHECKS[platform];
      const key = (i) => `${platform}:${i}`;
      const found = list.filter((_, i) => ans[key(i)] === 'found').length;
      const done = list.filter((_, i) => ans[key(i)]).length;
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-hero">
          <section class="card grad ${found ? 'g-rose' : 'g-orchid'} roomy stack rise">
            <div class="hero-title">${found ? L(T(`${found} thing(s) to look at`, `${found} విషయాలు చూడాలి`, `${found} बातें देखनी हैं`)) : L(T('Nothing worrying yet', 'ఇప్పటివరకు ఆందోళన లేదు', 'अभी तक कुछ चिंताजनक नहीं'))}</div>
            ${ticks((done / list.length) * 100, { count: 30 })}
            <p class="small" style="opacity:.85">${L(T(`${done} of ${list.length} checks done. The phone app also checks screen lock, accessibility services, device admins and USB debugging automatically on Android.`, `${list.length}లో ${done} పూర్తి.`, `${list.length} में से ${done} पूरी।`))}</p>
            <div class="seg-lite row" style="gap:8px">
              <button class="btn btn-sm ${platform === 'iphone' ? 'btn-white' : 'btn-glass'}" data-platform="iphone">iPhone</button>
              <button class="btn btn-sm ${platform === 'android' ? 'btn-white' : 'btn-glass'}" data-platform="android">Android</button>
            </div>
          </section>
          <div class="stack">
            ${list.map(([title, where, look], i) => html`<section class="card rise" ${ans[key(i)] === 'found' ? 'style="border:1.5px solid var(--accent)"' : ''}>
              <b>${L(title)}</b>
              <p class="small" style="color:var(--info)">${L(where)}</p>
              <p class="small muted">${L(look)}</p>
              <div class="row mt-2" style="gap:8px">
                <button class="btn btn-sm ${ans[key(i)] === 'fine' ? '' : 'btn-soft'}" data-ans="${key(i)}" data-v="fine">${icon('check')} ${L(T('Looks fine', 'బాగుంది', 'ठीक है'))}</button>
                <button class="btn btn-sm ${ans[key(i)] === 'found' ? 'btn-accent' : 'btn-soft'}" data-ans="${key(i)}" data-v="found">${icon('circle-alert')} ${L(T('Found something', 'ఏదో కనిపించింది', 'कुछ मिला'))}</button>
              </div>
            </section>`)}
          </div>
        </div>
        ${found ? html`<section class="card rise" style="border:1.5px solid var(--accent)">
          <div class="card-head"><h2 class="card-title" style="color:var(--accent)">${icon('shield-alert')} ${L(T('Before you remove anything', 'ఏదైనా తొలగించే ముందు', 'कुछ भी हटाने से पहले'))}</h2></div>
          <p class="small ink2">${L(T('Removing a spy app or sharing can tell the person you found it. If they could react badly, plan first: screenshot what you found, keep it in the Vault, and talk to the 181 women helpline. In danger now? Call 112.', 'స్పై యాప్ తొలగిస్తే ఆ వ్యక్తికి తెలిసిపోవచ్చు. ముందు స్క్రీన్‌షాట్ తీసి వాల్ట్‌లో ఉంచి 181కి మాట్లాడండి. ప్రమాదంలో ఉంటే 112.', 'जासूसी ऐप हटाने से उसे पता चल सकता है। पहले स्क्रीनशॉट लेकर वॉल्ट में रखें, 181 से बात करें। ख़तरे में हों तो 112।'))}</p>
          <div class="row wrap mt-3"><button class="btn btn-accent" data-call="181">${icon('phone-call')} 181</button><a class="btn btn-ghost" href="#/vault">${icon('folder-lock')} ${L(T('Vault', 'వాల్ట్', 'वॉल्ट'))}</a><a class="btn btn-ghost" href="#/sakhi/online-harm">${icon('image-off')} ${L(T('Online Abuse Help', 'ఆన్‌లైన్ వేధింపు సహాయం', 'ऑनलाइन उत्पीड़न मदद'))}</a></div>
        </section>` : ''}
        <p class="small muted rise">${L(T('No check can prove a phone is clean. If you still feel watched, a factory reset (after saving evidence) removes almost all spy apps.', 'ఏ తనిఖీ ఫోన్ పూర్తిగా సురక్షితమని నిరూపించదు.', 'कोई जाँच पक्का नहीं कह सकती कि फ़ोन साफ़ है।'))}</p>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'click', '[data-platform]', (e, b) => { platform = b.dataset.platform; draw(); }),
      on(el, 'click', '[data-ans]', (e, b) => { store.update('privacyCheck', (x) => ({ ...x, [b.dataset.ans]: b.dataset.v }), {}); draw(); }),
      on(el, 'click', '[data-call]', (e, b) => dial(b.dataset.call)),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ Hidden Camera Check ═════════════════════════ */
const SPOTS = [
  T('Smoke detectors, wall clocks and alarm clocks', 'స్మోక్ డిటెక్టర్లు, గడియారాలు', 'स्मोक डिटेक्टर, घड़ियाँ'),
  T('USB chargers, power sockets and extension boards', 'USB ఛార్జర్లు, సాకెట్లు', 'USB चार्जर, सॉकेट'),
  T('Mirrors (fingernail test: no gap between nail and reflection can mean a two-way mirror)', 'అద్దాలు (గోరు పరీక్ష)', 'आईने (नाख़ून टेस्ट)'),
  T('Photo frames, wall hooks and decorations', 'ఫోటో ఫ్రేములు, హుక్కులు', 'फ़ोटो फ़्रेम, हुक'),
  T('TV, set-top box, AC, air purifier, speakers', 'TV, సెట్-టాప్ బాక్స్, AC, స్పీకర్లు', 'TV, सेट-टॉप बॉक्स, AC, स्पीकर'),
  T('Trial rooms: ceiling corners, behind the mirror, hooks', 'ట్రయల్ రూమ్: పైకప్పు మూలలు, అద్దం వెనుక', 'ट्रायल रूम: छत के कोने, आईने के पीछे'),
  T('Wi-Fi list: networks named like a camera ("IPC", "CAM")', 'Wi-Fi జాబితా: "IPC", "CAM" పేర్లు', 'Wi-Fi सूची: "IPC", "CAM" नाम'),
];
export const cameraCheck = {
  render(el, { route }) {
    const draw = () => {
      const ticked = store.get('cameraCheck') || {};
      const n = SPOTS.filter((_, i) => ticked[i]).length;
      mount(el, html`<div class="page">
        ${pageHead(route)}
        <div class="grid g-hero">
          <section class="card grad g-orchid roomy stack rise">
            <span class="tile lg glass-tile">${icon('video-off')}</span>
            <div class="hero-title">${L(T(`${n} of ${SPOTS.length} places checked`, `${SPOTS.length}లో ${n} చోట్లు`, `${SPOTS.length} में से ${n} जगह`))}</div>
            ${ticks((n / SPOTS.length) * 100, { count: 30 })}
            <p class="small" style="opacity:.85">${L(T('Lights off, torch on, go slowly. This helps you look; it is not a guarantee. The phone app adds a magnetic sweep with the phone’s magnetometer.', 'లైట్లు ఆపి, టార్చ్ వేసి, నెమ్మదిగా. ఇది సహాయం మాత్రమే, హామీ కాదు.', 'लाइट बंद, टॉर्च चालू, धीरे-धीरे। यह मदद है, गारंटी नहीं।'))}</p>
          </section>
          <section class="card rise">
            <div class="card-head"><h2 class="card-title">${icon('flashlight')} ${L(T('Torch glint', 'టార్చ్ మెరుపు', 'टॉर्च की चमक'))}</h2></div>
            <ol class="small ink2 steps-list">
              <li>${L(T('Turn off the lights and close the curtains.', 'లైట్లు ఆపి కర్టెన్లు వేయండి.', 'लाइट बंद करें, पर्दे लगाएँ।'))}</li>
              <li>${L(T('Hold your phone torch next to your eye and sweep slowly.', 'ఫోన్ టార్చ్ కంటి పక్కన పట్టుకుని నెమ్మదిగా తిప్పండి.', 'टॉर्च आँख के पास रखकर धीरे घुमाएँ।'))}</li>
              <li>${L(T('A lens shows as a tiny sharp blue or purple dot that stays when you move a little.', 'లెన్స్ చిన్న నీలం/ఊదా చుక్కలా మెరుస్తుంది.', 'लेंस छोटे नीले/बैंगनी बिंदु जैसा चमकता है।'))}</li>
              <li>${L(T('Night cameras: open your selfie camera in the dark; infrared lights show as purple dots.', 'చీకటిలో సెల్ఫీ కెమెరా తెరవండి; IR లైట్లు ఊదా చుక్కలుగా.', 'अंधेरे में सेल्फ़ी कैमरा खोलें; IR लाइट बैंगनी बिंदु।'))}</li>
            </ol>
          </section>
        </div>
        <section class="card rise">
          <div class="card-head"><h2 class="card-title">${icon('list-checks')} ${L(T('Where cameras hide', 'కెమెరాలు ఎక్కడ దాక్కుంటాయి', 'कैमरे कहाँ छिपते हैं'))}</h2></div>
          <div class="list">${SPOTS.map((s, i) => html`<label class="check"><input type="checkbox" data-spot="${i}" ${ticked[i] ? 'checked' : ''}><span class="box">${icon('check')}</span><span>${L(s)}</span></label>`)}</div>
        </section>
        <section class="card rise" style="border:1.5px solid var(--accent)">
          <div class="card-head"><h2 class="card-title" style="color:var(--accent)">${icon('triangle-alert')} ${L(T('If you find a camera', 'కెమెరా కనిపిస్తే', 'अगर कैमरा मिले'))}</h2></div>
          <p class="small ink2">${L(T('Do not touch it. Photograph it where it is, leave the room and call 112. Hidden recording of a woman is a crime (BNS s.77, IT Act s.66E).', 'తాకకండి. ఫోటో తీసి గది బయటకు వెళ్లి 112కు కాల్ చేయండి. ఇది నేరం (BNS 77, IT 66E).', 'छुएँ नहीं। फ़ोटो लें, कमरे से निकलें और 112 पर कॉल करें। यह अपराध है (BNS 77, IT 66E)।'))}</p>
          <div class="row wrap mt-3"><button class="btn btn-accent" data-call="112">${icon('phone-call')} 112</button><a class="btn btn-ghost" href="#/sakhi/online-harm">${icon('image-off')} ${L(T('Online Abuse Help', 'ఆన్‌లైన్ వేధింపు సహాయం', 'ऑनलाइन उत्पीड़न मदद'))}</a></div>
        </section>
      </div>`);
    };
    draw();
    const offs = [
      on(el, 'change', '[data-spot]', (e, i) => { store.update('cameraCheck', (x) => ({ ...x, [i.dataset.spot]: i.checked }), {}); draw(); }),
      on(el, 'click', '[data-call]', (e, b) => dial(b.dataset.call)),
    ];
    return () => offs.forEach((f) => f());
  },
};

/* ═════════════════════════ More (phone tab): the whole menu as cards ═════════════════════════ */
export const more = {
  render(el, { route }) {
    mount(el, html`<div class="page">
      ${pageHead(route)}
      ${NAV.filter((g) => g.id !== 'dashboard').map((g) => html`<section class="card rise">
        <div class="card-head"><h2 class="card-title">${icon(g.icon)} ${L(g.title)}</h2><span class="badge ink">${g.items.length}</span></div>
        <div class="list">${g.items.map((i) => html`<a class="lrow" href="${i.href}"><span class="tile ${TINT[g.id] || ''}">${icon(i.icon)}</span><span class="grow"><b>${L(i.label)}</b>${i.hint ? html`<span>${L(i.hint)}</span>` : ''}</span>${icon('chevron-right', 'class="chev"')}</a>`)}</div>
      </section>`)}
    </div>`);
  },
};
