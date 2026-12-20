// R5.1: Reusable Text-to-Speech Play/Replay/Stop button in the selected language (en-IN / te-IN / hi-IN).
import { useState } from 'react';
import { Button } from './index';
import { speak, stopSpeaking } from '../sakhi/voice';
import { useT } from '../theme';

export function SpeakButton({ text, compact = true }: { text: string; compact?: boolean }) {
  const { tr, lang } = useT();
  const [speaking, setSpeaking] = useState(false);

  const toggle = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    speak(text, lang);
    setTimeout(() => setSpeaking(false), 5000);
  };

  return (
    <Button
      small={compact}
      kind="soft"
      icon={speaking ? 'stop.fill' : 'speaker.wave.2.fill'}
      title={speaking ? tr('Stop', 'ఆపండి', 'रोकें') : tr('Read aloud', 'వినండి', 'सुनें')}
      onPress={toggle}
    />
  );
}
