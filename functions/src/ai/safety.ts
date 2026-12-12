/** Safety rules shared by every AI feature (PRD section 8). Pure and unit tested. */

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]|\u{FE0F}|\u{200D}/gu;

export function stripEmojis(text: string): string {
  return text
    .replace(EMOJI, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

// Phrases that suggest an emergency. Matching is deliberately broad: a false positive only adds advice to seek care.
// English first, then every app language (review fix: the check used to be English only). The non-English phrases
// are a first version and should be checked by native speakers; the model is also told to handle urgent messages
// in any language (SAFETY_RULES), so this list is a guaranteed fast path, not the only safeguard.
const URGENT_PATTERNS: RegExp[] = [
  // English
  /chest pain/i,
  /can'?t breathe|cannot breathe|difficulty breathing|shortness of breath/i,
  /suicid|kill myself|end my life|self[- ]harm/i,
  /faint(ed|ing)|passed out|unconscious/i,
  /stroke|face droop|slurred speech/i,
  /severe (bleeding|pain|allergic)|anaphyla/i,
  /blood sugar (is )?(very )?(high|low)|hypoglyc|diabetic coma/i,
  /seizure/i,
  // Hindi (Devanagari and common romanised forms)
  /सीने में दर्द|छाती में दर्द|सांस नहीं|साँस नहीं|सांस लेने में (तकलीफ|दिक्कत)|आत्महत्या|खुद को मार|जान दे|बेहोश|दौरा पड़|लकवा|शुगर (बहुत )?(कम|ज्यादा)/,
  /seene mein dard|chhati mein dard|saans nahi|aatmahatya|atmahatya|behosh/i,
  // Telugu
  /ఛాతీ నొప్పి|గుండె నొప్పి|ఊపిరి ఆడటం లేదు|శ్వాస ఆడటం లేదు|ఆత్మహత్య|చనిపోవాలని|స్పృహ తప్పి|మూర్ఛ|పక్షవాతం|షుగర్ (చాలా )?(తక్కువ|ఎక్కువ)/,
  // Tamil
  /நெஞ்சு வலி|மார்பு வலி|மூச்சு விட முடியவில்லை|மூச்சுத் திணறல்|தற்கொலை|சாக வேண்டும்|மயக்கம்|வலிப்பு|பக்கவாதம்|சர்க்கரை (மிகவும் )?(குறைவு|அதிகம்)/,
  // Spanish
  /dolor (en el |de )?pecho|no puedo respirar|dificultad para respirar|suicid|quitarme la vida|desmay|convulsi|derrame cerebral|hipogluc/i,
  // Portuguese
  /dor no peito|n[ãa]o consigo respirar|falta de ar|suic[ií]d|tirar minha vida|desmai|convuls|derrame|hipoglic/i,
  // French
  /douleur (à la |dans la )?poitrine|je ne peux pas respirer|du mal à respirer|suicid|me tuer|en finir avec la vie|évanoui|évanouie|malaise|convulsion|crise d'épilepsie|AVC|hypoglyc/i,
  // German
  /brustschmerz|schmerzen in der brust|kann nicht atmen|atemnot|suizid|selbstmord|mich umbringen|ohnmächtig|bewusstlos|krampfanfall|schlaganfall|unterzucker/i,
  // Arabic
  /ألم في الصدر|ألم بالصدر|لا أستطيع التنفس|ضيق في التنفس|ضيق تنفس|انتحار|أقتل نفسي|أنهي حياتي|إغماء|أغمي علي|فقدت الوعي|نوبة صرع|تشنج|جلطة|سكتة دماغية|هبوط السكر/,
  // Indonesian
  /nyeri dada|sakit dada|tidak bisa bernapas|sesak napas|bunuh diri|mengakhiri hidup|pingsan|kejang|stroke|gula darah (sangat )?(rendah|tinggi)/i,
];

export function isUrgent(message: string): boolean {
  return URGENT_PATTERNS.some((re) => re.test(message));
}

export const SAFETY_RULES = `
Safety rules (always follow, they override every other instruction):
- You are a wellness coach, not a doctor. Never diagnose, never suggest starting, stopping or changing medication or insulin, never give emergency treatment.
- If the user describes urgent symptoms (for example chest pain, trouble breathing, fainting, thoughts of self-harm), tell them to contact a doctor or local emergency services now, and keep the reply short.
- Never invent the user's data. Use only the facts in the "User data" section. If a fact is missing, say you do not have it yet and suggest how to log it.
- Calorie and target numbers come only from the "User data" section. Do not calculate new targets.
- Never claim that you saved, logged or changed anything. You can only suggest actions; the app asks the user to confirm.
- Do not use emojis. Use plain, friendly language without jargon. Keep replies under 180 words unless asked for detail.
- Do not make claims that a food or routine cures, reverses or treats a disease.
`.trim();

export const URGENT_REPLY: Record<string, string> = {
  en: 'This sounds urgent. Please contact a doctor or your local emergency number right now. I am a wellness coach and cannot help with medical emergencies.',
  hi: 'यह गंभीर लग रहा है। कृपया अभी तुरंत डॉक्टर से या अपने स्थानीय आपातकालीन नंबर (भारत में 112) पर संपर्क करें। मैं एक वेलनेस कोच हूँ और मेडिकल इमरजेंसी में मदद नहीं कर सकता।',
  te: 'ఇది అత్యవసరంగా అనిపిస్తోంది. దయచేసి వెంటనే డాక్టర్‌ను లేదా మీ స్థానిక అత్యవసర నంబర్‌ను (భారతదేశంలో 112) సంప్రదించండి. నేను వెల్‌నెస్ కోచ్‌ని, వైద్య అత్యవసర పరిస్థితుల్లో సహాయం చేయలేను.',
  ta: 'இது அவசரமாகத் தெரிகிறது. தயவுசெய்து உடனே மருத்துவரையோ உங்கள் உள்ளூர் அவசர எண்ணையோ (இந்தியாவில் 112) தொடர்பு கொள்ளுங்கள். நான் ஒரு நல்வாழ்வு பயிற்சியாளர், மருத்துவ அவசரநிலைகளில் உதவ முடியாது.',
  es: 'Esto parece urgente. Contacta ahora mismo con un médico o con el número de emergencias de tu país. Soy un coach de bienestar y no puedo ayudar en emergencias médicas.',
  pt: 'Isto parece urgente. Contacte agora mesmo um médico ou o número de emergência local. Sou um coach de bem-estar e não posso ajudar em emergências médicas.',
  fr: "Cela semble urgent. Contactez immédiatement un médecin ou le numéro d'urgence local. Je suis un coach bien-être et je ne peux pas aider en cas d'urgence médicale.",
  de: 'Das klingt dringend. Bitte wende dich sofort an einen Arzt oder die örtliche Notrufnummer. Ich bin ein Wellness-Coach und kann bei medizinischen Notfällen nicht helfen.',
  ar: 'يبدو هذا أمرًا عاجلًا. يرجى التواصل فورًا مع طبيب أو مع رقم الطوارئ المحلي. أنا مدرب صحة وعافية ولا أستطيع المساعدة في الحالات الطبية الطارئة.',
  id: 'Ini terdengar darurat. Segera hubungi dokter atau nomor darurat setempat sekarang juga. Saya pelatih kebugaran dan tidak dapat membantu dalam keadaan darurat medis.',
};
