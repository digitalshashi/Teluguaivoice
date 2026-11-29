export type GeekStyle = 'explainer' | 'review' | 'dev_life' | 'news' | 'quick_short';

export interface StyleOption {
  id: GeekStyle;
  name: string;
  nameTelugu: string;
  description: string;
  icon: string;
}

export const GEEK_STYLES: StyleOption[] = [
  {
    id: 'explainer',
    name: 'Tech Explainer',
    nameTelugu: 'టెక్ డీప్ డైవ్ (Explainer)',
    description: 'In-depth breakdown of concepts, architecture, or tools with relatable analogies.',
    icon: 'Brain'
  },
  {
    id: 'review',
    name: 'Gadget & Tech Review',
    nameTelugu: 'గ్యాడ్జెట్ రివ్యూ (Review)',
    description: 'Specs, performance benchmarks, real-world testing, pros and cons.',
    icon: 'Smartphone'
  },
  {
    id: 'dev_life',
    name: 'Coder Life & Memes',
    nameTelugu: 'డెవలపర్ లైఫ్ (Dev Life)',
    description: 'Relatable coding struggles, bugs, deadline panic, production memes.',
    icon: 'Bug'
  },
  {
    id: 'news',
    name: 'Tech News & Leaks',
    nameTelugu: 'హాట్ బ్రేకింగ్ న్యూస్ (News)',
    description: 'High-energy updates on latest AI models, gadgets, or Silicon Valley drama.',
    icon: 'Flame'
  },
  {
    id: 'quick_short',
    name: '30-Sec Quick Reel / Short',
    nameTelugu: '30 సెకండ్స్ షార్ట్ (Reel)',
    description: 'Ultra punchy, fast-paced tech trick or mind-blowing fact.',
    icon: 'Zap'
  },
];

export const EMOTION_TAGS = [
  { tag: '[Excited]', label: 'ఉత్సాహం (Excited)', color: 'bg-emerald-100 text-emerald-700 border-emerald-300' },
  { tag: '[Curious]', label: 'కుతూహలం (Curious)', color: 'bg-blue-100 text-blue-700 border-blue-300' },
  { tag: '[Authoritative]', label: 'కాన్ఫిడెంట్ (Authoritative)', color: 'bg-indigo-100 text-indigo-700 border-indigo-300' },
  { tag: '[Whispering]', label: 'రహస్యం (Whispering)', color: 'bg-purple-100 text-purple-700 border-purple-300' },
  { tag: '[Laughing]', label: 'కామెడీ (Laughing)', color: 'bg-amber-100 text-amber-700 border-amber-300' },
  { tag: '[Dramatic]', label: 'ట్విస్ట్ (Dramatic)', color: 'bg-rose-100 text-rose-700 border-rose-300' },
  { tag: '[Calm]', label: 'ప్రశాంతం (Calm)', color: 'bg-slate-100 text-slate-700 border-slate-300' },
];

export const SAMPLE_GEEK_PROMPTS = [
  "Explain Docker containers vs Virtual Machines to a junior developer",
  "Review of latest Snapdragon processor vs Apple Silicon for gaming",
  "Why your code works in local environment but crashes in production",
  "Gemini vs ChatGPT - which AI coding assistant is better in 2026?",
  "How Git merge conflicts happen and the fastest way to fix them",
  "Why Chrome takes 10GB of RAM and how memory caching works"
];

// Generates high quality Telugu Geeks text via server-side Gemini API
export async function generateTeluguGeeksScript(
  prompt: string,
  style: GeekStyle = 'explainer'
): Promise<string> {
  try {
    const response = await fetch("/api/gemini/format-geeks", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prompt, style }),
    });

    if (response.ok) {
      const data = await response.json();
      if (data.script) {
        return data.script;
      }
    }
  } catch (err) {
    console.warn("Server Gemini formatting failed, falling back to local template engine:", err);
  }

  // Smart offline template generator
  return generateLocalTeluguGeeksScript(prompt, style);
}

// Fallback high quality template generator that creates customized Telugu Geeks scripts offline
export function generateLocalTeluguGeeksScript(prompt: string, style: GeekStyle): string {
  const cleanPrompt = prompt.trim() || "టెక్ ట్రెండ్స్ & కొత్త టెక్నాలజీ";

  switch (style) {
    case 'dev_life':
      return `[Excited] హలో గీక్స్! వెల్కమ్ బ్యాక్ టు తెలుగు గీక్స్! [Laughing] ఈ రోజు మనం మాట్లాడుకోబోయే టాపిక్ ఏంటో తెలుసా? "${cleanPrompt}"! 

[Curious] సాఫ్ట్‌వేర్ ఇంజనీర్స్ అందరికీ బాగా తెలిసిన ఒక భయానకమైన సీన్ ఏంటంటే... లోకల్ మిషన్‌లో అంతా గ్రీన్ టిక్ మార్క్స్, పర్ఫెక్ట్ గా రన్ అవుతుంది. [Dramatic] కానీ ప్రొడక్షన్‌కి పుష్ చేయగానే సర్వర్ మొత్తం క్రాష్! లాగ్స్ చూస్తే "Undefined is not a function" అని వెటకారంగా నవ్వుతుంటుంది!

[Authoritative] అసలు రూట్ కాజ్ ఏంటంటే... ఎన్విరాన్‌మెంట్ కాన్ఫిగరేషన్స్, డిపెండెన్సీ వర్షన్ మిస్‌మ్యాచ్, ఇంకా అన్‌హ్యాండిల్డ్ ఎర్రర్స్. డెవలపర్స్ ఎప్పుడూ లోకల్ టెస్టింగ్ తోనే రిలాక్స్ అయిపోకూడదు. స్టేజింగ్ ఎన్విరాన్‌మెంట్‌లో ఖచ్చితంగా ప్రాపర్ లోడ్ టెస్టింగ్ చేయాలి!

[Whispering] డెవలపర్స్ అందరికీ ఒక గోల్డెన్ ప్రో-టిప్ ఏంటంటే... ఫ్రైడే ఈవెనింగ్ 5 గంటలకి ప్రొడక్షన్ డెప్లాయ్‌మెంట్స్ ఎట్టిపరిస్థితుల్లోనూ పెట్టుకోవద్దు బాస్! వీకెండ్ మొత్తం పోతుంది!

[Excited] మరి మీ లైఫ్‌లో జరిగిన అత్యంత క్రేజీ బగ్ లేదా డెవలపర్ మూమెంట్ ఏంటి? కామెంట్స్‌లో షేర్ చేయండి! మరిన్ని తెలుగు టెక్ అప్‌డేట్స్ కోసం తెలుగు గీక్స్ ఛానల్ కి సబ్‌స్క్రైబ్ చేసుకోండి! జై హింద్!`;

    case 'review':
      return `[Excited] హలో టెక్ లవర్స్! అందరికీ నమస్కారం, వెల్కమ్ టు తెలుగు గీక్స్ గ్యాడ్జెట్ ల్యాబ్! ఈ రోజు మన ముందర ఉన్న హాట్ టాపిక్: "${cleanPrompt}"!

[Curious] మార్కెట్లో చాలా హైప్ ఉంది కదా, మరి నిజంగానే ఇది మన డబ్బులకి తగిన వాల్యూ ఇస్తుందా లేక కేవలం మార్కెటింగ్ స్టంటా? లెట్స్ ఫైండ్ అవుట్!

[Authoritative] ఫస్ట్ అఫ్ ఆల్, పర్ఫార్మెన్స్ పరంగా చూస్తే... చిప్‌సెట్ ఆర్కిటెక్చర్ చాలా అగ్రెసివ్ గా ఉంది. మల్టీ-టాస్కింగ్, హెవీ గ్రాఫిక్స్ గేమింగ్ లో ఫ్రేమ్ రేట్ అస్సలు డ్రాప్ అవ్వడం లేదు. థర్మల్ మేనేజ్మెంట్ కూడా చాలా ఇంప్రూవ్ చేశారు, కానీ 30 నిమిషాల ఎక్స్‌ట్రీమ్ స్ట్రెస్ టెస్ట్ లో కొద్దిగా వార్మ్ అవుతుంది.

[Dramatic] కానీ కెమెరా అండ్ బ్యాటరీ ఆప్టిమైజేషన్ విషయానికి వస్తే... రిజల్ట్స్ నిజంగా మైండ్ బ్లోయింగ్! సాఫ్ట్‌వేర్ ప్రాసెసింగ్ చాలా నాచురల్ గా ఉంది.

[Whispering] ఒక ఇన్‌సైడర్ సీక్రెట్ చెప్పనా? సేల్స్ ఆఫర్స్ లో బ్యాంక్ డిస్కౌంట్స్ వచ్చే వరకు వెయిట్ చేయండి, మినిమం 10 నుండి 15 శాతం సేవ్ అవుతుంది!

[Excited] ఇది నా ఫైనల్ వెర్డిక్ట్ బాస్! మీరు ఏమనుకుంటున్నారు? ఇది కొంటారా లేదా స్కిప్ చేస్తారా? కింద కామెంట్ సెక్షన్ లో చెప్పేయండి! మన ఛానల్ ని లైక్ చేసి సబ్‌స్క్రైబ్ చేయడం మర్చిపోకండి!`;

    case 'news':
      return `[Excited] బ్రేకింగ్ టెక్ అలర్ట్ గీక్స్! సిలికాన్ వ్యాలీ నుంచి ఇప్పుడే ఒక క్రేజీ అప్‌డేట్ వచ్చింది! టాపిక్ ఏంటంటే: "${cleanPrompt}"!

[Curious] అసలు టెక్ ఇండస్ట్రీ మొత్తం ఇప్పుడు ఈ ఒక్క విషయం గురించే ఎందుకు ఇంతలా చర్చించుకుంటోంది? దీని వెనుక ఉన్న బిగ్ స్ట్రాటజీ ఏంటి?

[Authoritative] కొత్త AI మోడల్స్ మరియు హార్డ్‌వేర్ ఆర్కిటెక్చర్ లో వస్తున్న ఈ మార్పులు రాబోయే రోజుల్లో ప్రతి ఒక్క సాఫ్ట్‌వేర్ ఇంజనీర్, అలాగే సాధారణ యూజర్ వాడే విధానాన్ని పూర్తిగా మార్చేయబోతున్నాయి. కాంపిటీషన్ చాలా పీక్స్ కి చేరుకుంది!

[Dramatic] నిన్న మొన్నటి వరకు ఇంపాజిబుల్ అనుకున్న ఫీచర్స్ ఇప్పుడు సింగిల్ క్లిక్ లో రియాలిటీ అయిపోతున్నాయి. ఇది కేవలం ఆరంభం మాత్రమే!

[Whispering] రేపటి టెక్ జాబ్స్ లో సర్వైవ్ అవ్వాలంటే మనం కూడా కొత్త టూల్స్ ని ఎప్పటికప్పుడు అప్‌గ్రేడ్ చేసుకుంటూ ఉండాలి!

[Excited] మీ టెక్ నాలెడ్జ్ ని ఎప్పుడూ టాప్ గేర్ లో ఉంచడానికి మన తెలుగు గీక్స్ ఛానల్ ని ఫాలో అవుతూ ఉండండి! వీడియో నచ్చితే ఒక లైక్ కొట్టండి!`;

    case 'quick_short':
      return `[Excited] ఒక్క నిమిషం బాస్! "${cleanPrompt}" గురించి మీకు ఈ మైండ్-బ్లోయింగ్ టెక్ ఫ్యాక్ట్ తెలుసా? 

[Curious] 90 శాతం మంది చేసే కామన్ మిస్టేక్ ఏంటో ఎప్పుడైనా గమనించారా? 

[Authoritative] సింపుల్ గా చెప్పాలంటే, సరైన ఆప్టిమైజేషన్ లేకపోతే ఎంత పెద్ద సిస్టమ్ అయినా స్లో అయిపోతుంది. కేవలం ఈ ఒక్క సెట్టింగ్ చేంజ్ చేస్తే మీ వర్క్‌ఫ్లో 2 ఎక్స్ ఫాస్ట్ అవుతుంది! 

[Whispering] ఈ సీక్రెట్ ట్రిక్ ని ఇప్పుడే సేవ్ చేసుకోండి. 

[Excited] ఇలాంటి క్విక్ టెక్ టిప్స్ కోసం ఇప్పుడే తెలుగు గీక్స్ కి సబ్‌స్క్రైబ్ చేయండి!`;

    case 'explainer':
    default:
      return `[Excited] హలో గీక్స్! వెల్కమ్ బ్యాక్ టు తెలుగు గీక్స్! ఈ రోజు మనం చాలా ఇంట్రెస్టింగ్ అండ్ మోస్ట్ రిక్వెస్టెడ్ టాపిక్ లోకి డీప్ డైవ్ చేయబోతున్నాం: "${cleanPrompt}"!

[Curious] చాలా మంది దీన్ని చాలా కాంప్లెక్స్ కాన్సెప్ట్ అనుకుంటారు. కానీ అసలు దీని వెనుక ఉన్న అసలైన ఇంజనీరింగ్ లాజిక్ ఏంటో సులభంగా అర్థం చేసుకుందాం రండి.

[Authoritative] బేసిక్ గా చెప్పాలంటే, ఇది ఒక పవర్‌ఫుల్ సిస్టమ్ లాంటిది. బ్యాకెండ్‌లో డేటా ఫ్లో ఎలా జరుగుతుందో గమనిస్తే... ప్రతి రిక్వెస్ట్ చాలా ఎఫీషియంట్ గా ప్రాసెస్ అవుతుంది. రిసోర్స్ మేనేజ్మెంట్ మరియు మెమరీ కేటాయింపులు చాలా నీట్ గా హ్యాండిల్ చేయబడతాయి.

[Laughing] మన హైదరాబాద్ బిర్యానీలో దమ్ సరిగ్గా కుదిరితే ఎంత పర్ఫెక్ట్ గా ఉంటుందో, కోడింగ్ లో కూడా ఆర్కిటెక్చర్ సరిగ్గా ప్లాన్ చేస్తే ఎలాంటి బగ్స్ లేకుండా అప్లికేషన్ అంత స్మూత్ గా రన్ అవుతుంది!

[Whispering] డెవలపర్స్ ఎవరూ చెప్పని ఒక ప్రో-టిప్ ఏంటంటే... ప్రాబ్లమ్‌ని చిన్న చిన్న పార్ట్స్ గా డివైడ్ చేసి డీబగ్ చేయడం ప్రాక్టీస్ చేయండి. సొల్యూషన్ చిటికెలో దొరుకుతుంది!

[Excited] మరి ఈ కాన్సెప్ట్ మీకు క్లియర్ గా అర్థమైందా? ఇంకా ఎలాంటి టెక్ టాపిక్స్ కావాలో కామెంట్స్‌లో పింగ్ చేయండి! మన తెలుగు గీక్స్ ఛానల్‌కి లైక్ కొట్టి, గంట సింబల్ నొక్కడం మర్చిపోకండి! థాంక్యూ ఫర్ వాచింగ్!`;
  }
}
