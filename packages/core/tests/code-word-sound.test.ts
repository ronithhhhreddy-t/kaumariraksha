import { describe, expect, it } from 'vitest';
import { understandHeard } from '../src/listen-words.ts';
import { soundKey } from '../src/sound-key.ts';

const code = 'Amma, perugu teesukuravali';
const kind = (t: string, c = code) => understandHeard(t, { codeWord: c, voice: true }).kind;

describe('the code word is recognised by sound, in any script', () => {
  it.each(['amma perugu teesukuravali', 'అమ్మ పెరుగు తీసుకురావాలి', 'అమ్మా, పెరుగు తీసుకురావాలి', 'अम्मा पेरुगु तीसुकुरावाली', 'Amma Peru good the sukuravali', 'Amma Perugu theesu curavali',
    'Amma perugu teesuku ravali', 'హలో అమ్మా పెరుగు తీసుకురావాలి సరేనా', 'hello amma perugu thisukuravali ok'])('%s', (t) => { expect(kind(t)).toBe('codeword'); });
  it.each(['Amma I am coming home', 'amma perugu', 'అమ్మ పాలు తీసుకురావాలి', 'Amma paalu teesukuravali', 'నాన్న పెరుగు తిన్నావా', 'పెరుగు తీసుకున్నాను', 'amma perugu annam tinnanu', 'मम्मी मैं घर आ रही हूँ', 'Amma, I will bring curd', ''])(
    'everyday talk does not set it off: %s', (t) => { expect(kind(t)).not.toBe('codeword'); });
  it('works the other way round: saved in Telugu or Hindi script, heard in English letters', () => {
    expect(kind('amma perugu teesukuravali', 'అమ్మ పెరుగు తీసుకురావాలి')).toBe('codeword');
    expect(kind('mummy dahi lana hai', 'मम्मी दही लाना है')).toBe('codeword');
    expect(kind('mom did you feed the cat', 'Mom, did you feed the cat?')).toBe('codeword');
  });
  it('a short code word must be said exactly, as whole words', () => {
    expect(kind('mala', 'mala')).toBe('codeword'); expect(kind('మాల', 'mala')).toBe('codeword');
    expect(kind('I speak Malayalam', 'mala')).toBe('none'); expect(kind('mela', 'mala')).toBe('none');
    expect(kind('amma', 'a')).toBe('none');
  });
  it('sound keys', () => { expect(soundKey('అమ్మ పెరుగు')).toBe(soundKey('Amma perugu')); expect(soundKey('दही')).toBe(soundKey('dahi')); });
});
