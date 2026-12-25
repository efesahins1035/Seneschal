// ElevenLabs ses etiketleri ([laughs], [whispers]...): yalniz bu liste etiket sayilir (public/app.js ile ayni); [1], [link], [Not] gibi metinlere dokunulmaz.
export const VOICE_TAG_NAMES = ['laughs', 'laughing', 'chuckles', 'whispers', 'sighs', 'excited', 'sarcastic', 'curious', 'crying', 'giggles', 'gasps', 'happy', 'sad', 'angry', 'calm', 'softly', 'pause', 'short pause', 'long pause', 'smiles', 'smiling', 'grins', 'grinning', 'laughing softly', 'laughs softly', 'giggling', 'chuckling', 'sighing', 'sighs softly', 'whispering', 'gently', 'warmly', 'warm', 'cheerful', 'cheerfully', 'playful', 'playfully', 'nervous', 'nervously', 'surprised', 'thoughtful', 'thoughtfully', 'serious', 'seriously', 'tired', 'relieved', 'amused', 'teasing', 'hopeful', 'concerned', 'empathetic', 'winks', 'nods', 'shrugs', 'snorts', 'exhales', 'inhales', 'gulps', 'clears throat', 'hums', 'sings', 'yawns', 'beat'];
export const VOICE_TAGS = VOICE_TAG_NAMES;
export const VOICE_TAG_RE = new RegExp(String.raw`\[\s*(?:${VOICE_TAG_NAMES.map((t) => t.replace(' ', String.raw`\s+`)).join('|')})\s*\]`, 'gi');

export const hasVoiceTags = (text) => { VOICE_TAG_RE.lastIndex = 0; return VOICE_TAG_RE.test(String(text ?? '')); };

// Etiketleri siler; kalan cift bosluklari toplar (satir sonlari korunur)
export const stripVoiceTags = (text) => String(text ?? '').replace(VOICE_TAG_RE, '').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([.,!?…;:])/g, '$1').replace(/^[ \t]+|[ \t]+$/gm, '').trim();
