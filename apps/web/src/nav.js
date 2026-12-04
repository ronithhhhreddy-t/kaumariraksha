// The sidebar / drawer menu: HOME · PROTECT · LOCATE · NURTURE · EMPOWER · ACCOUNT. Every item points at a
// real route in routes.js (tests/nav.test.js checks this). Items that are a section of an existing page
// (e.g. Silent SOS on the SOS page) use ?focus=<section> instead of a duplicate page: the router scrolls to
// [data-focus="<section>"] after the page renders.

const T = (en, te, hi) => ({ en, te, hi });
const I = (label, path, icon, focus) => ({ label, path, icon, focus: focus || null, href: `#${path}${focus ? `?focus=${focus}` : ''}` });

export const NAV = [
  { id: 'home', title: T('Home', 'హోమ్', 'होम'), icon: 'house', items: [I(T('Dashboard', 'డాష్‌బోర్డ్', 'डैशबोर्ड'), '/home', 'layout-dashboard')] },
  { id: 'protect', title: T('Protect', 'రక్షణ', 'सुरक्षा'), icon: 'shield', items: [
    I(T('Safety Shield', 'సేఫ్టీ షీల్డ్', 'सेफ़्टी शील्ड'), '/shield', 'shield'),
    I(T('Emergency SOS', 'అత్యవసర SOS', 'आपात SOS'), '/shield/sos', 'siren'),
    I(T('Silent SOS', 'నిశ్శబ్ద SOS', 'साइलेंट SOS'), '/shield/sos', 'eye-off', 'silent'),
    I(T('Voice Safety', 'వాయిస్ భద్రత', 'वॉइस सुरक्षा'), '/shield/voice', 'mic'),
    I(T('Safe Mode', 'సేఫ్ మోడ్', 'सेफ़ मोड'), '/shield/safe-mode', 'audio-lines'),
    I(T('Walk With Me', 'నాతో నడువు', 'मेरे साथ चलो'), '/shield/walk', 'footprints'),
    I(T('Arrival Timer', 'చేరిక టైమర్', 'पहुँच टाइमर'), '/shield/walk', 'timer', 'arrival'),
    I(T('Fake Call', 'నకిలీ కాల్', 'नकली कॉल'), '/shield/fake-call', 'phone-incoming'),
    I(T('Trusted Contacts', 'నమ్మకమైన కాంటాక్టులు', 'भरोसेमंद संपर्क'), '/shield/contacts', 'users'),
    I(T('Helplines', 'హెల్ప్‌లైన్లు', 'हेल्पलाइन'), '/shield/helplines', 'phone-call'),
    I(T('SOS History', 'SOS చరిత్ర', 'SOS इतिहास'), '/shield/sos', 'history', 'history'),
    I(T('Offline Safety', 'ఆఫ్‌లైన్ భద్రత', 'ऑफ़लाइन सुरक्षा'), '/shield/offline', 'wifi-off'),
    I(T('Night Drop', 'రాత్రి డ్రాప్', 'रात की ड्रॉप'), '/shield/night-drop', 'moon'),
    I(T('Safety Triggers', 'ట్రిగ్గర్లు', 'ट्रिगर'), '/shield/triggers', 'zap'),
    I(T('Accessibility', 'అందుబాటు', 'सुलभता'), '/shield/accessibility', 'accessibility'),
  ] },
  { id: 'locate', title: T('Locate', 'స్థానం', 'स्थान'), icon: 'map', items: [
    I(T('Safe Map', 'సేఫ్ మ్యాప్', 'सेफ़ मैप'), '/map', 'map'),
    I(T('Report an Incident', 'సంఘటన నివేదించండి', 'घटना की रिपोर्ट'), '/map/report', 'flag'),
    I(T('Safer Routes', 'సురక్షిత మార్గాలు', 'सुरक्षित रास्ते'), '/map/route', 'route'),
    I(T('Live Trips', 'లైవ్ ప్రయాణాలు', 'लाइव यात्राएँ'), '/map/trip', 'car'),
    I(T('Cab Tracking', 'క్యాబ్ ట్రాకింగ్', 'कैब ट्रैकिंग'), '/map/trip', 'car-taxi-front', 'cab'),
    I(T('Safe Spaces', 'సురక్షిత ప్రదేశాలు', 'सुरक्षित स्थान'), '/map/safe-spaces', 'store'),
    I(T('Nearby Help Points', 'దగ్గరి సహాయ కేంద్రాలు', 'पास के सहायता केंद्र'), '/map', 'hospital', 'help'),
    I(T('Disaster Alerts', 'విపత్తు హెచ్చరికలు', 'आपदा चेतावनी'), '/map/disaster', 'cloud-rain-wind'),
    I(T('Child Safety QR', 'పిల్లల భద్రత QR', 'बाल सुरक्षा QR'), '/map/child-qr', 'qr-code'),
  ] },
  { id: 'nurture', title: T('Nurture', 'సంరక్షణ', 'देखभाल'), icon: 'baby', items: [
    I(T('Maternal Dashboard', 'తల్లి డాష్‌బోర్డ్', 'मातृ डैशबोर्ड'), '/mother', 'baby'),
    I(T('Pregnancy Tracker', 'గర్భధారణ ట్రాకర్', 'गर्भावस्था ट्रैकर'), '/mother', 'calendar-heart', 'pregnancy'),
    I(T('Medical ID', 'మెడికల్ ID', 'मेडिकल ID'), '/settings', 'heart-pulse', 'medical'),
    I(T('Danger Signs', 'ప్రమాద సంకేతాలు', 'खतरे के संकेत'), '/mother/danger-signs', 'triangle-alert'),
    I(T('Vaccination Calendar', 'టీకాల క్యాలెండర్', 'टीकाकरण कैलेंडर'), '/mother/vaccines', 'syringe'),
    I(T('Nutrition / Poshan Thali', 'పోషణ్ థాలీ', 'पोषण थाली'), '/mother/nutrition', 'salad'),
    I(T('Mental Wellness / Manasu', 'మనసు', 'मनसु'), '/mother/manasu', 'smile'),
    I(T('ASHA Connect', 'ఆశా కనెక్ట్', 'आशा कनेक्ट'), '/mother/asha', 'hand-heart'),
    I(T('Children Profiles', 'పిల్లల ప్రొఫైల్స్', 'बच्चों की प्रोफ़ाइल'), '/mother', 'users-round', 'children'),
    I(T("Kids' Safety Mode", 'పిల్లల భద్రత మోడ్', 'बच्चों का सुरक्षा मोड'), '/mother/kids', 'toy-brick'),
  ] },
  { id: 'empower', title: T('Empower', 'సాధికారత', 'सशक्तिकरण'), icon: 'sparkles', items: [
    I(T('Sakhi AI Assistant', 'సఖి AI', 'सखी AI'), '/sakhi', 'messages-square'),
    I(T('Scam Detection', 'మోసం తనిఖీ', 'धोखाधड़ी जाँच'), '/sakhi/scam', 'scan-search'),
    I(T('Missing Child Assistance', 'తప్పిపోయిన పిల్లల సహాయం', 'गुमशुदा बच्चे की मदद'), '/sakhi/missing-child', 'user-search'),
    I(T('Online Abuse Protection', 'ఆన్‌లైన్ వేధింపుల రక్షణ', 'ऑनलाइन उत्पीड़न सुरक्षा'), '/sakhi/online-harm', 'image-off'),
    I(T('Tracker Scan', 'ట్రాకర్ స్కాన్', 'ट्रैकर स्कैन'), '/sakhi/tracker-scan', 'bluetooth'),
    I(T('Safety Planning', 'భద్రత ప్రణాళిక', 'सुरक्षा योजना'), '/sakhi/safety-plan', 'life-buoy'),
    I(T('Legal Library', 'చట్టాల గ్రంథాలయం', 'कानूनी पुस्तकालय'), '/sakhi/legal', 'scale'),
    I(T('Complaint Generator', 'ఫిర్యాదు ముసాయిదా', 'शिकायत मसौदा'), '/sakhi/complaint', 'file-pen'),
    I(T('Government Schemes', 'ప్రభుత్వ పథకాలు', 'सरकारी योजनाएँ'), '/yojana', 'landmark'),
    I(T('Scheme Applications', 'పథకం దరఖాస్తులు', 'योजना आवेदन'), '/yojana/applications', 'clipboard-check'),
    I(T('Encrypted Safety Vault', 'ఎన్‌క్రిప్టెడ్ వాల్ట్', 'एन्क्रिप्टेड वॉल्ट'), '/vault', 'folder-lock'),
    I(T('Safety Journal', 'భద్రత డైరీ', 'सुरक्षा डायरी'), '/sakhi/journal', 'notebook-pen'),
  ] },
  { id: 'account', title: T('Account', 'ఖాతా', 'खाता'), icon: 'user-round', items: [
    I(T('Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'), '/account/notifications', 'bell'),
    I(T('Privacy & Security', 'గోప్యత & భద్రత', 'गोपनीयता और सुरक्षा'), '/settings/security', 'key-round'),
    I(T('Permissions', 'అనుమతులు', 'अनुमतियाँ'), '/settings/permissions', 'shield-check'),
    I(T('Offline Downloads', 'ఆఫ్‌లైన్ డౌన్‌లోడ్‌లు', 'ऑफ़लाइन डाउनलोड'), '/settings/offline', 'download'),
    I(T('Settings', 'సెట్టింగ్‌లు', 'सेटिंग्स'), '/settings', 'settings'),
    I(T('Demo Mode', 'డెమో మోడ్', 'डेमो मोड'), '/settings/demo', 'wand-sparkles'),
    I(T('About', 'గురించి', 'जानकारी'), '/settings/about', 'info'),
    I(T('Help Centre', 'సహాయ కేంద్రం', 'सहायता केंद्र'), '/help', 'life-buoy'),
  ] },
];

/** The menu section + item for a route (and optional focus), for breadcrumbs and the active indicator. */
export function navFor(path, focus = null) {
  for (const s of NAV) {
    const hit = s.items.find((i) => i.path === path && i.focus === focus) || (focus ? null : s.items.find((i) => i.path === path && !i.focus));
    if (hit) return { section: s, item: hit };
  }
  if (focus) return navFor(path, null);
  for (const s of NAV) { const hit = s.items.find((i) => path.startsWith(i.path + '/') && i.path !== '/'); if (hit) return { section: s, item: null }; }
  return null;
}

/** Case- and script-insensitive filter over every language's label. */
export function searchNav(q) {
  const needle = String(q || '').trim().toLowerCase();
  if (!needle) return NAV;
  return NAV.map((s) => ({ ...s, items: s.items.filter((i) => Object.values(i.label).some((v) => v.toLowerCase().includes(needle)) || Object.values(s.title).some((v) => v.toLowerCase().includes(needle))) }))
    .filter((s) => s.items.length);
}
