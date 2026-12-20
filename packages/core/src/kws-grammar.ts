// Word list for the offline Telugu recogniser (Vosk small-te 0.42, bundled in the Android app).
// Free-form Telugu with that model is poor (87.9 % WER on Fleurs, per alphacephei), so the help-word listener
// restricts it to a grammar: the help phrases below PLUS everyday words. The everyday words matter: with a grammar
// of help words only, every sentence would be forced onto the nearest help word (false SOS). understandHeard()
// still makes the decision on the text; this list only shapes what the recogniser can write.
// Words the model does not know are dropped by Vosk with a warning (checked with ml/eval/telugu-kws: every word below is in its vocabulary).

/** Help phrases, as whole entries so the decoder prefers them as a unit. */
export const TE_HELP_PHRASES = [
  'సహాయం', 'సాయం', 'సహాయం చేయండి', 'నాకు సహాయం కావాలి', 'కాపాడండి', 'నన్ను కాపాడండి', 'ఎవరైనా కాపాడండి', 'రక్షించండి',
  'నన్ను వదలండి', 'నన్ను వదిలేయండి', 'వదులు', 'అత్యవసరం', 'ప్రమాదం', 'పోలీస్', 'పోలీసులు', 'హెల్ప్', 'హెల్ప్ మీ', 'సేవ్ మీ',
  'ఎమర్జెన్సీ', 'సఖి', 'సఖీ', 'దయచేసి', 'అమ్మా', 'అయ్యో',
];

/** Everyday words that soak up ordinary speech. */
export const TE_EVERYDAY = (
  'నేను నువ్వు మీరు మేము వాళ్ళు అతను ఆమె ఇది అది ఇక్కడ అక్కడ ఎక్కడ ఎప్పుడు ఎందుకు ఏమిటి ఎలా ఎంత ఉంది ఉన్నారు ఉన్నాను లేదు ' +
  'అవును కాదు సరే బాగుంది బాగా చాలా కొంచెం ఇంకా ఇప్పుడు రేపు నిన్న ఈరోజు రాత్రి ఉదయం సాయంత్రం ఇల్లు ఇంటికి ఆఫీసు బడి బస్సు ' +
  'ఆటో రైలు డబ్బులు ఫోన్ ఛార్జింగ్ అన్నం భోజనం టీ కాఫీ నీళ్ళు కూరగాయలు మార్కెట్ బజారు సినిమా పాట సీరియల్ వర్షం ఎండ చలి ' +
  'వాతావరణం పని పనిలో వంట పిల్లలు అమ్మ నాన్న అక్క అన్న చెల్లి తమ్ముడు పెళ్లి నెల వారం పరీక్ష నిద్ర ఆలస్యం రద్దీ వెళ్తున్నాను ' +
  'వెళ్దాం చూద్దాం తిన్నావా చేసింది చేస్తావా చూశావా అడిగాడు అన్నాడు వచ్చింది వస్తోంది పడుతోంది అయిపోయింది ' +
  'ఆగండి రండి వెళ్ళండి నమస్కారం అండి ఒక రెండు మూడు స్టేషన్ ఆసుపత్రి డాక్టర్ హీరో'
).split(' ');

/** The full grammar handed to Vosk ("[unk]" lets anything else stay unknown instead of being forced onto a word). */
export const TE_KWS_GRAMMAR: string[] = [...new Set([...TE_HELP_PHRASES, ...TE_EVERYDAY])].concat('[unk]');
