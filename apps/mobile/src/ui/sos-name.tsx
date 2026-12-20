// The name her trusted contacts see in an SOS text. Works without an account, and shows the exact first words they get.
import { TextInput } from 'react-native';
import { buildPhase2SosSms } from '@mother/core';
import { Card, T } from './index';
import { useStore, update } from '../state/store';
import { useT, useTheme } from '../theme';

export function SosNameCard() {
  const { tr } = useT();
  const { c } = useTheme();
  const name = useStore((s) => s.profile.name);
  const label = tr('Your name in SOS texts (English letters)', 'SOS సందేశాల్లో మీ పేరు (ఇంగ్లీష్ అక్షరాల్లో)', 'SOS संदेश में आपका नाम (अंग्रेज़ी अक्षरों में)');
  return (
    <Card>
      <T v="small" w="semi">{label}</T>
      <TextInput value={name} onChangeText={(v) => update((s) => ({ profile: { ...s.profile, name: v } }))} accessibilityLabel={label} maxLength={40} autoCapitalize="words"
        style={{ backgroundColor: c.surface2, borderRadius: 14, padding: 14, fontSize: 17, color: c.ink }} />
      <T v="caption" muted>{tr('They will read:', 'వారికి ఇలా కనిపిస్తుంది:', 'उन्हें यह दिखेगा:')} “{buildPhase2SosSms(null, { name, kind: 'first' }).split(/ (?:Location|My last)/)[0]}”</T>
    </Card>
  );
}
