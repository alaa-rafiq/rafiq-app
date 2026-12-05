// Lists every phrase that is recorded ahead of time. Run: esbuild bundle, then scripts/gen-voice.py.
import seed from "../src/data/seed-base.json";
import arData from "../src/data/drug-names-ar.json";
import { brandLabel } from "../src/lib/api";
import { nameSeg, DOSE_WORD, doseSeg, TIMES_WORD, timeSeg, sentences } from "../src/lib/voice";

const names = new Set<string>();
const arNames = ((arData as any).names ?? arData) as Record<string, { generic_ar?: string }>;
for (const d of (seed as any).drugs) {
  if (arNames[d.id]?.generic_ar) names.add(nameSeg(arNames[d.id].generic_ar!));
  names.add(nameSeg(d.generic_name));
}
for (const b of (seed as any).drug_brand_names) names.add(nameSeg(brandLabel(b, "ar") ?? b.brand_name));

const out = new Set<string>(names);
out.add(doseSeg("كما في الوصفة"));
out.add(TIMES_WORD);
for (let h = 0; h < 24; h++) for (const m of [0, 15, 30, 45]) out.add(timeSeg(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`));

// Fixed talk-screen replies (the modern standard Arabic text spoken in talk.tsx and ixvoice.ts), cut into sentences.
const fixed = [
  "إذا كانت الحالة طارئة، فاتصل بالإسعاف على الرقم 123 الآن، أو توجه إلى أقرب قسم طوارئ. ثم تحدث إلى الطبيب أو الصيدلي. لا أستطيع المساعدة في هذه الحالة.",
  "لا يوجد شيء ينتظر منك الآن. يمكنك أن تسألني عن أدويتك.",
  "حسنا، لم أسجل شيئا.",
  "لا توجد أدوية مسجلة لديك. أضف أدويتك أولا.",
  "لحظة واحدة، أحضر أدويتك.",
  "لا توجد جرعة تنتظر التسجيل الآن. إذا تناولت دواء ليس لدي، فاسأل الصيدلي أو الطبيب.",
  "إذا لم تكن متأكدا من أنك تناولته، فاسأل الصيدلي أو الطبيب.",
  "لا توجد جرعة متأخرة.",
  "لا توجد جرعات أخرى اليوم.",
  "لا توجد جرعات اليوم.",
  "لديك جرعة متأخرة لم تسجل. يمكنك أن تسألني: ماذا آخذ الآن؟",
  "لم أفهم السؤال. يمكنك أن تسأل: ماذا آخذ الآن؟ أو: ما أدويتي اليوم؟ أو: كم بقي على الجرعة القادمة؟",
  "هذه معلومات إرشادية فقط. اسأل الصيدلي أو الطبيب قبل أن تتناولهما معا.",
  "هذه الأسماء ليست في قائمتي، لذلك لا يوجد تقييم للتفاعل.",
  "لا يوجد تقييم للتفاعل بينهما لدي.",
  "يوجد تفاعل مسجل ومهم بينهما.",
  "توجد معلومة مسجلة عن التفاعل بينهما.",
];
for (const f of fixed) for (const s of sentences(f)) out.add(s);
console.log(JSON.stringify([...out].filter(Boolean)));
