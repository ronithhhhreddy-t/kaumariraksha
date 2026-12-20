// Sign in / create account, shared by Account (More) and onboarding. Email + password, or phone + 6-digit SMS code
// (Supabase Auth). Phone works only when an SMS provider is switched on in Supabase Auth: until then the server
// refuses and this form says so — it never shows "code sent" unless the server accepted the request.
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { DemoPersona } from '@mother/core';
import { Card, T, Button, Row, Banner, Icon, Tag } from './index';
import { Field } from '../nav/kit';
import { signIn, signUp, sendPasswordReset, sendPhoneOtp, verifyPhoneOtp, validate, currentSession, type Session } from '../platform/auth';
import { resendWait } from '../platform/auth-rules';
import { quickLogin, quickLoginPersonas, quickLoginEnabled } from '../platform/quick-login';
import { pullAccount } from '../platform/auth';
import { useT, useTheme } from '../theme';

/** Quick Login / Test Accounts: renders nothing unless this is a staging build pointed at the staging project. */
function QuickLoginPanel({ onDone }: { onDone: (p: DemoPersona) => void }) {
  const { c } = useTheme();
  const personas = quickLoginPersonas();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!personas.length) return null;
  const chosen = personas.find((p) => p.id === pick);
  const go = async () => {
    if (!chosen) return;
    setBusy(true); setError(null);
    const r = await quickLogin(chosen.id);
    setBusy(false);
    if (r.ok) onDone(r.persona); else setError(r.error);
  };
  return (
    <Card>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel="Quick Login, test accounts, staging build only">
        <Row>
          <Icon name="key.fill" color={c.muted} />
          <T w="semi" style={{ flex: 1 }}>Quick Login / Test Accounts</T>
          <Tag text="STAGING" tone="warn" />
          <Icon name={open ? 'chevron.up' : 'chevron.down'} color={c.muted} />
        </Row>
      </Pressable>
      {open ? (
        <>
          {personas.map((p) => (
            <Pressable key={p.id} onPress={() => setPick(p.id)} accessibilityRole="radio" accessibilityState={{ checked: pick === p.id }} accessibilityLabel={`${p.name}. ${p.scenario}`} style={{ paddingVertical: 6 }}>
              <Row>
                <Icon name={pick === p.id ? 'checkmark.circle.fill' : 'circle'} color={pick === p.id ? c.accent : c.muted} />
                <View style={{ flex: 1 }}>
                  <T w="semi">{p.name}</T>
                  <T v="small" muted>{p.scenario}</T>
                </View>
              </Row>
            </Pressable>
          ))}
          <Button title={busy ? '…' : chosen ? `Sign in as ${chosen.name}` : 'Choose a test account'} onPress={go} disabled={!chosen || busy} />
          <T v="small" muted>Synthetic accounts on the staging server; never in a store build. Demo mode stays on, so no real SMS or calls.</T>
          {error ? <Banner tone="bad" text={error} /> : null}
        </>
      ) : null}
    </Card>
  );
}

/** Staging builds only: proves WHICH Supabase identity is signed in, read live from the server (RLS), not from
 *  this phone's local state. Used by the Quick Login end-to-end flows (apps/mobile/.maestro). */
export function TestSessionCard({ session }: { session: Session }) {
  const [acct, setAcct] = useState<Awaited<ReturnType<typeof pullAccount>> | 'loading'>('loading');
  useEffect(() => { let on = true; pullAccount().then((a) => { if (on) setAcct(a); }); return () => { on = false; }; }, [session.user.id]);
  if (!quickLoginEnabled()) return null;
  const persona = quickLoginPersonas().find((p) => p.email === session.user.email);
  const exp = new Date(session.expires_at * 1000);
  return (
    <Card>
      <Row><T w="semi" style={{ flex: 1 }}>Test session</T><Tag text="STAGING" tone="warn" /></Row>
      <T v="small">User ID {session.user.id.slice(0, 8)}</T>
      <T v="small">{session.user.email}{persona ? ` · persona ${persona.id}` : ''}</T>
      <T v="small">Token valid until {String(exp.getHours()).padStart(2, '0')}:{String(exp.getMinutes()).padStart(2, '0')}</T>
      {acct === 'loading' ? <T v="small" muted>Loading from server…</T> : acct ? (
        <>
          <T v="small">Server profile {acct.name} · {acct.lang} · SOS {acct.sosLang} · onboarding {acct.onboarded ? 'complete' : 'unfinished'}</T>
          <T v="small">Server contacts {acct.contacts.length}{acct.contacts.length ? ` (${acct.contacts.map((c) => c.status).join(', ')})` : ''}</T>
        </>
      ) : <T v="small" color="#b42318">Server profile could not be loaded</T>}
    </Card>
  );
}

export function AccountForm({ onSignedIn, onQuickLogin, defaultName = '' }: { onSignedIn?: (s: Session) => void; onQuickLogin?: (p: DemoPersona) => void; defaultName?: string }) {
  const { tr } = useT();
  const { c } = useTheme();
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const wait = resendWait(sentAt, now);
  useEffect(() => { if (!wait) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [wait > 0]);
  const clear = () => { setError(null); setInfo(null); };

  const emailSubmit = async () => {
    clear();
    const bad = validate(email, password, mode);
    if (bad) { setError(bad); return; }
    setBusy(true);
    const r = mode === 'signup' ? await signUp(email, password, name) : await signIn(email, password);
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setPassword('');
    if (r.message) setInfo(r.message);
    if (r.session) onSignedIn?.(r.session);
  };
  const sendCode = async () => {
    clear(); setBusy(true);
    const r = await sendPhoneOtp(phone);
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setSentTo(r.phone); setSentAt(Date.now()); setNow(Date.now());
    setInfo(tr(`Code requested for ${r.phone}. It can take a minute to arrive.`, `${r.phone}కి కోడ్ అడిగాం. రావడానికి ఒక నిమిషం పట్టవచ్చు.`, `${r.phone} पर कोड माँगा गया। आने में एक मिनट लग सकता है।`));
  };
  const checkCode = async () => {
    if (!sentTo) return;
    clear(); setBusy(true);
    const r = await verifyPhoneOtp(sentTo, code);
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    if (r.session) onSignedIn?.(r.session);
  };

  return (
    <>
    <QuickLoginPanel onDone={(p) => { if (onQuickLogin) onQuickLogin(p); else { const s = currentSession(); if (s) onSignedIn?.(s); } }} />
    <Card>
      <Row>
        {(['email', 'phone'] as const).map((m) => (
          <Button key={m} small kind={method === m ? 'primary' : 'soft'} style={{ flex: 1 }} icon={m === 'email' ? 'envelope.fill' : 'phone.fill'} title={m === 'email' ? tr('Email', 'ఈమెయిల్', 'ईमेल') : tr('Phone', 'ఫోన్', 'फ़ोन')} onPress={() => { setMethod(m); clear(); }} />
        ))}
      </Row>
      {method === 'email' ? (
        <>
          <Row>
            {(['signup', 'signin'] as const).map((m) => (
              <Pressable key={m} onPress={() => { setMode(m); clear(); }} accessibilityRole="button" accessibilityState={{ selected: mode === m }} style={{ flex: 1, padding: 6 }}>
                <T v="small" w={mode === m ? 'bold' : 'semi'} center color={mode === m ? c.accent : c.muted}>{m === 'signin' ? tr('I have an account', 'నాకు ఖాతా ఉంది', 'मेरा खाता है') : tr('New account', 'కొత్త ఖాతా', 'नया खाता')}</T>
              </Pressable>
            ))}
          </Row>
          {mode === 'signup' ? <Field label={tr('Your name (optional)', 'మీ పేరు (ఐచ్ఛికం)', 'आपका नाम (वैकल्पिक)')} value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={60} /> : null}
          <Field label={tr('Email', 'ఈమెయిల్', 'ईमेल')} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" />
          <Field label={tr('Password', 'పాస్‌వర్డ్', 'पासवर्ड')} value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} textContentType={mode === 'signup' ? 'newPassword' : 'password'} onSubmitEditing={emailSubmit} returnKeyType="go" />
          <Button title={busy ? '…' : mode === 'signup' ? tr('Create account', 'ఖాతా సృష్టించు', 'खाता बनाएँ') : tr('Sign in', 'సైన్ ఇన్', 'साइन इन')} onPress={emailSubmit} disabled={busy} />
          {mode === 'signin' ? (
            <Pressable onPress={async () => { clear(); setBusy(true); const r = await sendPasswordReset(email); setBusy(false); if (r.ok) setInfo(r.message ?? null); else setError(r.error); }} accessibilityRole="button" style={{ alignSelf: 'center', padding: 8 }}>
              <T v="small" w="semi" color={c.accent}>{tr('Forgot password? Email me a reset link', 'పాస్‌వర్డ్ మర్చిపోయారా? రీసెట్ లింక్ పంపండి', 'पासवर्ड भूल गईं? रीसेट लिंक भेजें')}</T>
            </Pressable>
          ) : null}
        </>
      ) : (
        <>
          <Field label={tr('Mobile number', 'మొబైల్ నంబర్', 'मोबाइल नंबर')} value={phone} onChangeText={(v) => { setPhone(v); if (sentTo) { setSentTo(null); setCode(''); } }} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="+91" />
          {sentTo ? <Field label={tr('6-digit code', '6 అంకెల కోడ్', '6 अंकों का कोड')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} onSubmitEditing={checkCode} /> : null}
          {sentTo ? <Button title={busy ? '…' : tr('Verify code', 'కోడ్ నిర్ధారించు', 'कोड जाँचें')} onPress={checkCode} disabled={busy || code.length !== 6} /> : null}
          <Button kind={sentTo ? 'ghost' : 'primary'} title={wait ? tr(`Send again in ${wait} s`, `${wait} సె. తర్వాత మళ్లీ`, `${wait} से. बाद फिर से`) : sentTo ? tr('Send a new code', 'కొత్త కోడ్ పంపండి', 'नया कोड भेजें') : tr('Send code by SMS', 'SMSలో కోడ్ పంపండి', 'SMS से कोड भेजें')} onPress={sendCode} disabled={busy || wait > 0} />
        </>
      )}
      {error ? <Banner tone="bad" text={error} /> : null}
      {info ? <Banner tone="ok" text={info} /> : null}
    </Card>
    </>
  );
}
