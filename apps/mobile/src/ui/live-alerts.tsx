// Live alerts from Supabase Realtime (src/platform/realtime.ts), shown over every screen while signed in.
// An alert only says what the server reported; tapping it dismisses it. Nothing here starts or stops an SOS.
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLive, dismissAlert, type LiveAlert } from '../platform/realtime';
import { useTheme, useT } from '../theme';
import { Icon, T } from './index';

const ICON: Record<LiveAlert['kind'], 'sos' | 'figure.walk' | 'person.badge.plus' | 'checkmark.circle.fill' | 'bell.fill'> =
  { sos: 'sos', journey: 'figure.walk', accepted: 'person.badge.plus', ack: 'checkmark.circle.fill', notice: 'bell.fill' };

type Tr = (en: string, te: string, hi: string) => string;
function words(a: LiveAlert, tr: Tr): string {
  const who = a.who || tr('Your trusted contact', 'మీ నమ్మకమైన కాంటాక్ట్', 'आपके भरोसेमंद संपर्क');
  const ack: Record<string, string> = {
    on_my_way: tr('is on the way', 'దారిలో ఉన్నారు', 'रास्ते में हैं'),
    contacting_services: tr('is contacting emergency services', 'అత్యవసర సేవలను సంప్రదిస్తున్నారు', 'आपातकालीन सेवाओं से संपर्क कर रहे हैं'),
    cannot_help: tr('cannot help right now', 'ఇప్పుడు సహాయం చేయలేరు', 'अभी मदद नहीं कर सकते'),
    need_info: tr('needs more information', 'మరింత సమాచారం కావాలి', 'को और जानकारी चाहिए'),
  };
  const text = {
    sos: tr('Someone who made you a trusted contact started an SOS', 'మిమ్మల్ని నమ్మకమైన కాంటాక్ట్‌గా చేర్చిన ఒకరు SOS ప్రారంభించారు', 'जिन्होंने आपको भरोसेमंद संपर्क बनाया है, उन्होंने SOS शुरू किया'),
    journey: tr('Someone who made you a trusted contact shared a journey with you', 'మిమ్మల్ని నమ్మకమైన కాంటాక్ట్‌గా చేర్చిన ఒకరు ప్రయాణాన్ని మీతో పంచుకున్నారు', 'जिन्होंने आपको भरोसेमंद संपर्क बनाया है, उन्होंने अपनी यात्रा आपके साथ साझा की'),
    accepted: `${who} ${tr('accepted your invitation', 'మీ ఆహ్వానాన్ని అంగీకరించారు', 'ने आपका निमंत्रण स्वीकार किया')}`,
    ack: `${who} ${ack[a.response ?? ''] ?? tr('answered', 'స్పందించారు', 'ने जवाब दिया')}`,
    notice: a.title ?? '',
  }[a.kind];
  return a.demo ? `${text} ${tr('(test)', '(టెస్ట్)', '(टेस्ट)')}` : text;
}

export function LiveAlerts() {
  const { alerts } = useLive();
  const { tr } = useT();
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  if (!alerts.length) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: top + 8, left: 12, right: 12, gap: 8, zIndex: 50 }}>
      {alerts.slice(0, 2).map((a) => {
        const urgent = a.kind === 'sos';
        return (
          <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={`${words(a, tr)}. ${tr('Tap to dismiss', 'తీసివేయడానికి నొక్కండి', 'हटाने के लिए टैप करें')}`} onPress={() => dismissAlert(a.id)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 20, backgroundColor: urgent ? c.accent : c.surface, borderWidth: urgent ? 0 : 1, borderColor: c.line2, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
            <Icon name={ICON[a.kind]} size={18} color={urgent ? '#fff' : c.accent} />
            <T v="small" w="semi" color={urgent ? '#fff' : c.ink} style={{ flex: 1 }}>{words(a, tr)}</T>
            <Icon name="xmark" size={14} color={urgent ? '#fff' : c.muted} />
          </Pressable>
        );
      })}
    </View>
  );
}
