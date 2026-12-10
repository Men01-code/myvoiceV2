import type {
  BuiltInReferenceSample,
  DialogueLine,
  PrebuiltVoice,
  SampleScript,
  VoiceAnalysis,
  VoicePreset,
} from "../types/voice";

export const KAMVOX_ENHANCED_MEDIA_URL =
  "/assets/aistudio/kamvox_voice_2_enhance_cb6d78ca.mp4";

export const DEFAULT_REFERENCE_MEDIA_URL =
  "/assets/aistudio/Voice_for_Kamvox_2_a6d8bc7e.mp4";

export const KDR_REFERENCE_MEDIA_URL =
  "/assets/aistudio/_4___________________________________________________________________Game_Changer_-___________-_YouTube_-_Google_Chrome_2026-12-10_11-25-50_9668fac7.mp4";

export const GHOST_SHIP_REFERENCE_MEDIA_URL =
  "/assets/aistudio/_4_______________________________Ghost_Ship_-___________-_YouTube_-_Google_Chrome_2026-12-10_11-55-08_6e063ae1.mp4";

export const KAMVOX_ENHANCED_ANALYSIS: VoiceAnalysis = {
  transcript:
    "សួស្តីអ្នកទាំងអស់គ្នា មកជួបគ្នាជាថ្មីម្តងទៀតហើយ។ ថ្ងៃនេះខ្ញុំបានទៅរករឿងល្អឯកមួយទៀតហើយ មកចែកជូនអ្នកទាំងអស់គ្នាស្តាប់ ដែលរឿងនេះមានចំណងជើងថា Tulsa King។ រឿងចាប់ផ្តើមនៅក្នុងពន្ធនាគារមួយកន្លែង ដែល Dwight Manfredi ហៅថា The General ត្រូវ...",
  tone: "Warm close-mic baritone · Studio-enhanced narrator",
  pacing: "Unhurried 135–145 WPM storytelling steps with gentle pauses",
  articulation:
    "Soft chest resonance, smooth clause phrasing, deliberate beat before English titles",
  summary:
    "Intimate studio-polished male Khmer narrator: starts with a bright, welcoming lift, steps steadily clause-by-clause without rushing, pauses gently before English names, and settles warmly at sentence endings.",
  recommendedBaseVoice: "Charon",
  stylePrompt:
    "Studio-enhanced close-mic Khmer male narrator matching warm podcast-grade Cambodian movie recaps. Speak in relaxed, unhurried conversational Khmer (~140 WPM): open greetings with a friendly upward lift, connect narrative clauses smoothly without robotic chops, take a natural half-beat pause before English movie or character names (pronouncing them clearly inside the Khmer rhythm), and drop gently into warm chest resonance at Khmer Khan (។) endings.",
  sampleTestScript:
    "សួស្តីអ្នកទាំងអស់គ្នា មកជួបគ្នាជាថ្មីម្តងទៀតហើយ។ ថ្ងៃនេះខ្ញុំបានទៅរករឿងល្អឯកមួយទៀតហើយ មកចែកជូនអ្នកទាំងអស់គ្នាស្តាប់ ដែលរឿងនេះមានចំណងជើងថា Tulsa King។ រឿងចាប់ផ្តើមនៅក្នុងពន្ធនាគារមួយកន្លែង ដែល Dwight Manfredi ហៅថា The General ត្រូវបានដោះលែង។",
};

export const DEFAULT_REFERENCE_ANALYSIS: VoiceAnalysis = {
  transcript:
    "សួស្តីអ្នកទាំងអស់គ្នា មកជួបគ្នាជាថ្មីម្តងទៀតហើយ។ ថ្ងៃនេះខ្ញុំបានទៅរករឿងល្អឯកមួយទៀតហើយ មកចែកជូនអ្នកទាំងអស់គ្នាស្តាប់ ដែលរឿងនេះមានចំណងជើងថា Tulsa King។ រឿងចាប់ផ្តើមនៅក្នុងពន្ធនាគារមួយកន្លែង ដែល Dwight Manfredi ហៅថា The General ត្រូវ...",
  tone: "Warm baritone · Engaging movie-recap narrator",
  pacing: "Steady conversational rhythm with crisp story-beat pauses",
  articulation:
    "Clear Khmer diction with smooth switching into English names",
  summary:
    "Confident male Khmer storytelling voice with natural conversational warmth, friendly welcoming opening energy, and measured suspense as the plot begins.",
  recommendedBaseVoice: "Charon",
  stylePrompt:
    "Warm, confident male Khmer storyteller voice modeled on modern Khmer movie-recap narration. Speak fluent, natural spoken Khmer with clear articulation, gentle studio warmth, engaging conversational emphasis on hooks, clean pauses at Khmer sentence endings, and smooth, unforced pronunciation of English proper nouns.",
  sampleTestScript:
    "សួស្តីអ្នកទាំងអស់គ្នា មកជួបគ្នាជាថ្មីម្តងទៀតហើយ។ ថ្ងៃនេះខ្ញុំនឹងនាំអ្នកទាំងអស់គ្នាទៅតាមដានរឿងដ៏ជក់ចិត្តមួយ ដែលចាប់ផ្តើមពីទីក្រុង New York រហូតដល់ទឹកដីថ្មីមួយទៀត។",
};

export const KDR_REFERENCE_ANALYSIS: VoiceAnalysis = {
  transcript:
    "សាច់រឿងត្រូវបានចាប់ផ្តើមឡើងជាមួយនឹងទិដ្ឋភាពនៅក្នុងផ្ទះមួយ ដែលមានបុរសចំណាស់ម្នាក់មានឈ្មោះថា Satya បានភ្ញាក់ពីដំណេកមកដោយសេចក្តីរន្ធត់ ដោយសារតែគាត់យល់សុបិនអាក្រក់។ ហ្នឹងហើយ ដោយសារតែគាត់ភ័យរន្ធត់ខ្លាំងពេកជាមួយនឹងការយល់សុបិនមួយហ្នឹង គាត់...",
  tone: "Expressive mid-tenor · Dramatic Khmer drama recap",
  pacing: "Crisp, brisk storytelling drive with urgent tension peaks",
  articulation:
    "Sharp Khmer consonants, natural spoken connectors (ហ្នឹងហើយ), and clear character names",
  summary:
    "Energetic, dramatic Khmer movie-recap voice with tight pacing, emotional urgency on tense plot moments, and authentic conversational Khmer transitions.",
  recommendedBaseVoice: "Puck",
  stylePrompt:
    "Expressive, crisp Khmer male drama-recap narrator. Deliver Khmer storytelling with lively forward momentum, heightened emotional tension on dramatic words, natural conversational emphasis on colloquial connectors, and clean pronunciation of character names.",
  sampleTestScript:
    "សាច់រឿងត្រូវបានចាប់ផ្តើមឡើងជាមួយនឹងទិដ្ឋភាពនៅក្នុងផ្ទះមួយ ដែលបុរសម្នាក់ឈ្មោះ Satya បានភ្ញាក់ពីដំណេកដោយសេចក្តីរន្ធត់។ ហ្នឹងហើយ អាថ៌កំបាំងដ៏ធំមួយកំពុងរង់ចាំគាត់នៅខាងក្រៅ។",
};

export const GHOST_SHIP_REFERENCE_ANALYSIS: VoiceAnalysis = {
  transcript:
    "សួស្តីប្រិយមិត្តទាំងអស់គ្នា ស្វាគមន៍មកកាន់វីដេអូថ្មី នៅក្នុងថ្ងៃហ្នឹងដែរ ខ្ញុំនឹងនិយាយបកស្រាយទៅកាន់រឿងមួយដែលមានចំណងជើងថា Ghost Ship ដែលវាគឺជាសាច់រឿងមួយនិយាយអំពីកប៉ាល់ខ្មោចមួយ ដែលបានបាត់ខ្លួនរាប់សិបឆ្នាំទៅហើយ...",
  tone: "Deep-warm cinematic · Suspense mystery storyteller",
  pacing: "Smooth continuous legato flow with subtle mystery swells",
  articulation:
    "Polished Khmer storytelling cadence with seamless English film titles",
  summary:
    "Rich, steady male Khmer mystery-recap narrator with an inviting intro hook that glides smoothly into atmospheric suspense without abrupt stops.",
  recommendedBaseVoice: "Fenrir",
  stylePrompt:
    "Polished, deep-warm male Khmer mystery narrator matching classic Khmer film-recap storytelling. Open with a welcoming upward cadence, then glide through clauses in a smooth continuous legato flow with subtle melodic rise-and-fall, eerie suspense emphasis on mysterious details, minimal choppy breaks, and crisp pronunciation of English movie titles.",
  sampleTestScript:
    "សួស្តីប្រិយមិត្តទាំងអស់គ្នា ស្វាគមន៍មកកាន់វីដេអូថ្មី នៅក្នុងថ្ងៃហ្នឹងដែរ ខ្ញុំនឹងនិយាយបកស្រាយទៅកាន់រឿងមួយដែលមានចំណងជើងថា Ghost Ship ដែលនិយាយអំពីកប៉ាល់អាថ៌កំបាំងមួយដែលបានបាត់ខ្លួនរាប់សិបឆ្នាំទៅហើយ។",
};

export const BUILT_IN_REFERENCES: BuiltInReferenceSample[] = [
  {
    id: "kamvox-enhanced",
    label: "Kamvox Enhanced",
    fileName: "kamvox_voice_2_enhance.mp4",
    mediaUrl: KAMVOX_ENHANCED_MEDIA_URL,
    presetId: "kamvox-enhanced-studio",
    analysis: KAMVOX_ENHANCED_ANALYSIS,
  },
  {
    id: "kamvox",
    label: "Kamvox Raw",
    fileName: "Voice_for_Kamvox_2.mp4",
    mediaUrl: DEFAULT_REFERENCE_MEDIA_URL,
    presetId: "kamvox-storyteller",
    analysis: DEFAULT_REFERENCE_ANALYSIS,
  },
  {
    id: "kdr-recap",
    label: "KDR Recap",
    fileName: "KDR_Game_Changer_Recap.mp4",
    mediaUrl: KDR_REFERENCE_MEDIA_URL,
    presetId: "kdr-drama-recap",
    analysis: KDR_REFERENCE_ANALYSIS,
  },
  {
    id: "ghost-ship",
    label: "Ghost Ship",
    fileName: "KDR_Ghost_Ship_Recap.mp4",
    mediaUrl: GHOST_SHIP_REFERENCE_MEDIA_URL,
    presetId: "ghost-ship-mystery",
    analysis: GHOST_SHIP_REFERENCE_ANALYSIS,
  },
];

export const VOICE_OPTIONS: Array<{
  id: PrebuiltVoice;
  label: string;
  timbre: string;
}> = [
  { id: "Charon", label: "Charon", timbre: "Warm baritone · Storytelling" },
  { id: "Puck", label: "Puck", timbre: "Crisp & lively · Drama recap" },
  { id: "Fenrir", label: "Fenrir", timbre: "Deep resonant · Suspense" },
  { id: "Kore", label: "Kore", timbre: "Clear & poised · Female lead" },
  { id: "Zephyr", label: "Zephyr", timbre: "Gentle & calm · Documentary" },
];

export const KHMER_VOICE_PRESETS: VoicePreset[] = [
  {
    id: "kamvox-enhanced-studio",
    name: "Kamvox Enhanced",
    role: "Studio Close-Mic Recap (Matched)",
    genderLabel: "Male",
    voiceName: "Charon",
    pace: "natural",
    stylePrompt: KAMVOX_ENHANCED_ANALYSIS.stylePrompt,
  },
  {
    id: "kamvox-storyteller",
    name: "Kamvox Storyteller",
    role: "Warm Movie Recap & Narration",
    genderLabel: "Male",
    voiceName: "Charon",
    pace: "natural",
    stylePrompt: DEFAULT_REFERENCE_ANALYSIS.stylePrompt,
  },
  {
    id: "kdr-drama-recap",
    name: "KDR Drama Recap",
    role: "Fast Dramatic Film Recap",
    genderLabel: "Male",
    voiceName: "Puck",
    pace: "brisk",
    stylePrompt: KDR_REFERENCE_ANALYSIS.stylePrompt,
  },
  {
    id: "ghost-ship-mystery",
    name: "Ghost Ship Mystery",
    role: "Smooth Cinematic Mystery Recap",
    genderLabel: "Male",
    voiceName: "Fenrir",
    pace: "natural",
    stylePrompt: GHOST_SHIP_REFERENCE_ANALYSIS.stylePrompt,
  },
  {
    id: "dramatic-cinema",
    name: "Cinema Thriller",
    role: "Slow Suspense & Thriller",
    genderLabel: "Male",
    voiceName: "Fenrir",
    pace: "slow",
    stylePrompt:
      "Deep, measured Khmer narrator for suspense and drama stories. Deliver phrases with rich baritone weight, deliberate pauses before reveals, and crisp Khmer clarity.",
  },
  {
    id: "phnom-penh-anchor",
    name: "Broadcast Anchor",
    role: "News & Briefing",
    genderLabel: "Female",
    voiceName: "Kore",
    pace: "natural",
    stylePrompt:
      "Clear, authoritative Khmer broadcast news anchor. Maintain steady professional poise, balanced intonation, and crisp pronunciation of dates, places, and titles.",
  },
  {
    id: "calm-folktale",
    name: "Evening Folktale",
    role: "Audiobook & Calm Reading",
    genderLabel: "Female",
    voiceName: "Zephyr",
    pace: "slow",
    stylePrompt:
      "Soft, soothing Khmer audiobook narrator. Gentle breath control, unhurried storytelling warmth, and peaceful cadence suited for long listening.",
  },
];

export const SAMPLE_SCRIPTS: SampleScript[] = [
  {
    id: "kamvox-recap",
    title: "Movie Recap Intro (Kamvox Style)",
    category: "Storytelling",
    text: "សួស្តីអ្នកទាំងអស់គ្នា មកជួបគ្នាជាថ្មីម្តងទៀតហើយ។ ថ្ងៃនេះខ្ញុំបានទៅរករឿងល្អឯកមួយទៀតហើយ មកចែកជូនអ្នកទាំងអស់គ្នាស្តាប់ ដែលរឿងនេះមានចំណងជើងថា Tulsa King។ រឿងចាប់ផ្តើមនៅក្នុងពន្ធនាគារមួយកន្លែង ដែល Dwight Manfredi ហៅថា The General ត្រូវបានដោះលែងបន្ទាប់ពីជាប់ឃុំអស់រយៈពេលម្ភៃប្រាំឆ្នាំ។",
  },
  {
    id: "kdr-game-changer",
    title: "Drama Recap Opening (KDR Style)",
    category: "Drama Recap",
    text: "សាច់រឿងត្រូវបានចាប់ផ្តើមឡើងជាមួយនឹងទិដ្ឋភាពនៅក្នុងផ្ទះមួយ ដែលមានបុរសចំណាស់ម្នាក់មានឈ្មោះថា Satya បានភ្ញាក់ពីដំណេកមកដោយសេចក្តីរន្ធត់ ដោយសារតែគាត់យល់សុបិនអាក្រក់។ ហ្នឹងហើយ ដោយសារតែគាត់ភ័យរន្ធត់ខ្លាំងពេកជាមួយនឹងការយល់សុបិនមួយហ្នឹង គាត់ក៏ចាប់ផ្តើមស្វែងរកការពិតភ្លាមៗ។",
  },
  {
    id: "ghost-ship-intro",
    title: "Mystery Film Recap (Ghost Ship Style)",
    category: "Mystery Recap",
    text: "សួស្តីប្រិយមិត្តទាំងអស់គ្នា ស្វាគមន៍មកកាន់វីដេអូថ្មី នៅក្នុងថ្ងៃហ្នឹងដែរ ខ្ញុំនឹងនិយាយបកស្រាយទៅកាន់រឿងមួយដែលមានចំណងជើងថា Ghost Ship ដែលវាគឺជាសាច់រឿងមួយនិយាយអំពីកប៉ាល់ខ្មោចមួយ ដែលបានបាត់ខ្លួនរាប់សិបឆ្នាំទៅហើយ។",
  },
  {
    id: "morning-brief",
    title: "Phnom Penh Morning Brief",
    category: "News",
    text: "សួស្តីប្រិយមិត្តអ្នកស្តាប់ជាទីមេត្រី។ ព្រឹកនេះនៅទីក្រុងភ្នំពេញ អាកាសធាតុមានភាពស្រឡះល្អ និងមានខ្យល់បក់ត្រជាក់ស្រួល។ សូមអរគុណដែលតែងតែតាមដានព័ត៌មានប្រចាំថ្ងៃជាមួយយើងខ្ញុំ។",
  },
  {
    id: "folktale",
    title: "Calm Khmer Folktale",
    category: "Audiobook",
    text: "កាលពីព្រេងនាយ នៅក្នុងភូមិដ៏ស្ងប់ស្ងាត់មួយក្បែរមាត់ទន្លេមេគង្គ មានបុរសអ្នកនេសាទម្នាក់ដែលតែងតែក្រោកពីព្រលឹមជារៀងរាល់ថ្ងៃ។ គាត់ស្រឡាញ់ធម្មជាតិ និងតែងតែចែករំលែករឿងរ៉ាវល្អៗដល់ក្មេងៗក្នុងភូមិ។",
  },
];

export const DEFAULT_DIALOGUE_LINES: DialogueLine[] = [
  {
    id: "line-1",
    speaker: "A",
    text: "សួស្តីអ្នកទាំងអស់គ្នា ថ្ងៃនេះយើងមានរឿងថ្មីមួយគួរឲ្យចាប់អារម្មណ៍ខ្លាំងណាស់ មកជជែកគ្នាលេង។",
  },
  {
    id: "line-2",
    speaker: "B",
    text: "ពិតមែនឬ? រឿងអ្វីទៅ ចង់ដឹងដល់ហើយ និយាយប្រាប់បន្តិចមើល។",
  },
  {
    id: "line-3",
    speaker: "A",
    text: "រឿងនេះនិយាយអំពីអ្នករចនាសំឡេងម្នាក់នៅភ្នំពេញ ដែលអាចបង្កើតសំឡេងអានអត្ថបទខ្មែរបានយ៉ាងធម្មជាតិដូចមនុស្សពិតៗ។",
  },
];
