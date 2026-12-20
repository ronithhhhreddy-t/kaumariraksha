// Help Centre: short answers to the questions that matter in a crisis, the helplines, and where to read more.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, T, Row, Button, Icon } from '../../../../src/ui';
import { Page, Divider, Line, useDial } from '../../../../src/nav/kit';
import { useT, useTheme } from '../../../../src/theme';
import { IOS } from '../../../../src/platform/os';

export default function Help() {
  const router = useRouter();
  const { tr } = useT();
  const { c } = useTheme();
  const dial = useDial();
  const [open, setOpen] = useState(0);
  const faq: [string, string][] = [
    [tr('How do I send an SOS?', 'SOS ఎలా పంపాలి?', 'SOS कैसे भेजें?'), tr(`Hold the red SOS button for 3 seconds, or tap it 5 times quickly — on the home screen${IOS ? ', the bar above the tabs, or your Apple Watch' : ' or the bar above the tabs'}. ${IOS ? 'A message with your location opens for your trusted contacts; tap Send.' : 'All your trusted contacts get an SMS with your location at once, and new ones as you move.'} Calling 112 is one tap.`, IOS ? 'SOS బటన్‌ను 3 సెకన్లు నొక్కి ఉంచండి. మీ స్థానంతో మెసేజ్ తెరుచుకుంటుంది; పంపు నొక్కండి.' : 'SOS బటన్‌ను 3 సెకన్లు నొక్కి ఉంచండి, లేదా త్వరగా 5 సార్లు ట్యాప్ చేయండి. మీ కాంటాక్టులందరికీ మీ స్థానంతో SMS వెంటనే దానంతట అదే వెళ్తుంది.', IOS ? 'लाल SOS बटन 3 सेकंड दबाए रखें। आपकी जगह वाला संदेश खुलेगा; भेजें दबाएँ।' : 'लाल SOS बटन 3 सेकंड दबाए रखें, या जल्दी 5 बार टैप करें। आपके सभी संपर्कों को आपकी जगह के साथ SMS तुरंत अपने-आप जाता है।')],
    [tr('Someone is forcing me to cancel', 'ఎవరో రద్దు చేయమని బలవంతం చేస్తున్నారు', 'कोई रद्द करने को मजबूर कर रहा है'), tr('Type your SOS (duress) PIN instead of your normal PIN. The screen says “cancelled” but the SOS continues silently.', 'సాధారణ PINకు బదులు SOS PIN టైప్ చేయండి. రద్దయినట్టు కనిపిస్తుంది కానీ SOS కొనసాగుతుంది.', 'सामान्य PIN की जगह SOS PIN डालें। रद्द दिखेगा पर SOS चुपचाप चलता रहेगा।')],
    IOS ? [tr('Why do I have to tap Send?', 'పంపు ఎందుకు నొక్కాలి?', 'भेजें क्यों दबाना पड़ता है?'), tr('iPhone never lets an app send an SMS or place a call by itself. The app opens the message ready to go; you tap once. It says “composer opened”, not “delivered”, because only the network can confirm delivery.', 'ఐఫోన్ యాప్‌ను స్వయంగా SMS పంపనివ్వదు. ఒక్క టాప్ చాలు.', 'iPhone ऐप को ख़ुद SMS भेजने नहीं देता। एक टैप काफ़ी है।')]
      : [tr('What is sent without a tap?', 'ట్యాప్ లేకుండా ఏమి వెళ్తుంది?', 'बिना टैप के क्या जाता है?'), tr('The SMS messages with your location go by themselves, also with the screen off. WhatsApp and a call to 112 need one tap: Android and WhatsApp do not let an app do these alone. “Sent” means the mobile network took the message; “Delivered” means it reached her phone.', 'మీ స్థానంతో SMS దానంతట అదే వెళ్తుంది, స్క్రీన్ ఆఫ్‌లో కూడా. WhatsApp, 112 కాల్‌కు ఒక ట్యాప్ కావాలి.', 'आपकी जगह वाला SMS अपने-आप जाता है, स्क्रीन बंद होने पर भी। WhatsApp और 112 कॉल के लिए एक टैप चाहिए।')],
    [tr('Does it work without internet?', 'ఇంటర్నెట్ లేకుండా పనిచేస్తుందా?', 'क्या बिना इंटरनेट चलता है?'), tr('Yes: SOS by SMS, GPS, Sakhi, helplines, the vault and downloaded maps all work offline.', 'అవును: SMS SOS, GPS, సఖి, హెల్ప్‌లైన్లు, వాల్ట్ ఆఫ్‌లైన్‌లో పనిచేస్తాయి.', 'हाँ: SMS SOS, GPS, सखी, हेल्पलाइन, वॉल्ट ऑफ़लाइन चलते हैं।')],
    [tr('Is Sakhi a real person?', 'సఖి నిజమైన వ్యక్తా?', 'क्या सखी असली इंसान है?'), tr('No. Sakhi is an assistant that runs entirely on your phone. It quotes laws and schemes with sources, never diagnoses, and points you to people who can help.', 'కాదు. సఖి మీ ఫోన్‌లోనే నడిచే సహాయకురాలు.', 'नहीं। सखी आपके फ़ोन पर चलने वाली सहायक है।')],
  ];
  return (
    <Page title={tr('Help Centre', 'సహాయ కేంద్రం', 'सहायता केंद्र')}>
      <Card style={{ backgroundColor: c.accentSoft, borderColor: 'transparent' }}>
        <T w="bold">{tr('In danger right now?', 'ఇప్పుడు ప్రమాదంలో ఉన్నారా?', 'अभी खतरे में हैं?')}</T>
        <Row><Button kind="accent" title="112" icon="phone.fill" onPress={() => dial('112')} style={{ flex: 1 }} /><Button kind="soft" title={tr('181 Women', '181 మహిళలు', '181 महिला')} onPress={() => dial('181')} style={{ flex: 1 }} /></Row>
      </Card>
      <Card style={{ paddingVertical: 6 }}>
        {faq.map(([q, a], i) => (
          <View key={q}>{i ? <Divider /> : null}
            <Pressable onPress={() => setOpen(open === i ? -1 : i)} accessibilityRole="button" accessibilityState={{ expanded: open === i }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 }}>
              <T w="semi" style={{ flex: 1 }}>{q}</T>
              <View style={{ transform: [{ rotate: open === i ? '90deg' : '0deg' }] }}><Icon name="chevron.right" size={12} color={c.muted} /></View>
            </Pressable>
            {open === i ? <T v="small" color={c.ink2} style={{ paddingBottom: 12 }}>{a}</T> : null}
          </View>
        ))}
      </Card>
      <Line boxed icon="phone.fill" title={tr('All helplines', 'అన్ని హెల్ప్‌లైన్లు', 'सभी हेल्पलाइन')} onPress={() => router.navigate('/(tabs)/sakhi/helplines', { withAnchor: true })} />
      <Line boxed icon="info.circle" title={tr('About, limitations & privacy', 'పరిమితులు, గోప్యత', 'सीमाएँ और निजता')} onPress={() => router.push('/settings/about')} />
    </Page>
  );
}
