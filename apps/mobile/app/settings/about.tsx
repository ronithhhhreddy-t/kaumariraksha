// About: what MOTHER:001 is, and every limitation, visible in the app (docs/LIMITATIONS.md has the same list).
import { Stack } from 'expo-router';
import { Screen, T, Card, Banner } from '../../src/ui';
import { modelInfoText, LIMITS } from '../../src/limits';
import { IOS } from '../../src/platform/os';

export default function About() {
  return (
    <>
      <Stack.Screen options={{ title: 'About & limitations' }} />
      <Screen>
        <Card><T v="h2">MOTHER:001</T><T muted>Safety, maternal-care and welfare companion for women and children in India. Pilot: Visakhapatnam and the Araku / Ananthagiri ghat roads. Not a replacement for 112.</T></Card>
        {LIMITS.filter((g) => IOS || (g.title !== 'iPhone' && g.title !== 'Apple Watch')).filter((g) => !IOS || g.title !== 'Android').map((g) => (
          <Card key={g.title}><T w="bold">{g.title}</T>{g.items.map((i) => <T key={i} v="small">• {i}</T>)}</Card>
        ))}
        <Card><T w="bold">On-device models</T><T v="small">{modelInfoText()}</T></Card>
        <Banner tone="info" text="Privacy: health, location, recordings, medical ID and contacts stay encrypted on this phone. Location leaves the phone only during an SOS, a trip you start, or a missed check-in." />
      </Screen>
    </>
  );
}
