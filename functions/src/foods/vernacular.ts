/**
 * Everyday names for common IFCT 2017 ingredients, in English and in native script. IFCT stores technical names
 * ("Ladies finger", "Milk, whole, Cow") and only romanised regional names, so "పాలు", "வெண்டைக்காய்" or plain "egg"
 * found nothing, or found a sweet made with it. These names point at the same IFCT record; no value is added here.
 */
export interface Vernacular {
  aliases: string[];
  names: { te?: string; ta?: string; hi?: string };
}

/**
 * Household portions for foods IFCT lists only per 100 g. Weights are the edible portions published by USDA FoodData
 * Central (SR Legacy, food_portion) for the same food.
 */
export const PORTIONS: Record<string, Array<{ label: string; grams: number }>> = {
  D075: [{ label: '1 medium', grams: 123 }],
  E001: [{ label: '1 medium', grams: 182 }],
  E012: [{ label: '1 medium', grams: 118 }],
  F002: [{ label: '1 medium', grams: 61 }],
  F006: [{ label: '1 medium', grams: 213 }],
  G017: [{ label: '1 medium', grams: 110 }],
  L002: [{ label: '1 cup', grams: 244 }],
  M001: [{ label: '1 large', grams: 50 }],
  M004: [{ label: '1 large', grams: 50 }],
};

const v = (aliases: string[], te?: string, ta?: string, hi?: string): Vernacular => ({ aliases, names: { ...(te ? { te } : {}), ...(ta ? { ta } : {}), ...(hi ? { hi } : {}) } });

export const VERNACULAR: Record<string, Vernacular> = {
  // Cereals and millets (dry, uncooked)
  A003: v(['bajra raw', 'pearl millet', 'sajjalu', 'kambu'], 'సజ్జలు', 'கம்பு', 'बाजरा'),
  A005: v(['jowar raw', 'sorghum', 'jonnalu', 'cholam'], 'జొన్నలు', 'சோளம்', 'ज्वार'),
  A010: v(['ragi raw', 'finger millet', 'ragulu', 'kezhvaragu'], 'రాగులు', 'கேழ்வரகு', 'रागी'),
  A011: v(['poha raw', 'flattened rice', 'atukulu', 'aval'], 'అటుకులు', 'அவல்', 'चिवड़ा'),
  A015: v(['raw rice', 'uncooked rice', 'biyyam', 'arisi'], 'బియ్యం', 'அரிசி', 'कच्चा चावल'),
  A019: v(['atta', 'whole wheat flour', 'godhuma pindi', 'godhumai maavu'], 'గోధుమ పిండి', 'கோதுமை மாவு', 'आटा'),
  A022: v(['rava', 'sooji', 'semolina', 'bombay rava'], 'బొంబాయి రవ్వ', 'ரவை', 'सूजी'),
  // Pulses (dry, uncooked)
  B001: v(['raw chana dal', 'senagapappu', 'kadalai paruppu'], 'శనగపప్పు', 'கடலைப்பருப்பு', 'चना दाल'),
  B003: v(['raw urad dal', 'minapappu', 'ulundu'], 'మినపప్పు', 'உளுந்து', 'उड़द दाल'),
  B010: v(['raw moong dal', 'pesarapappu raw', 'pasi paruppu raw'], 'పెసరపప్పు', 'பாசிப்பருப்பு', 'मूंग दाल'),
  B011: v(['green gram', 'whole moong', 'pesalu', 'pachai payaru'], 'పెసలు', 'பச்சைப்பயறு', 'साबुत मूंग'),
  B012: v(['horse gram raw', 'ulavalu', 'kollu', 'huruli'], 'ఉలవలు', 'கொள்ளு', 'कुल्थी'),
  B021: v(['raw toor dal', 'kandipappu raw', 'thuvaram paruppu raw'], 'కందిపప్పు', 'துவரம்பருப்பு', 'अरहर दाल'),
  // Greens
  C002: v(['amaranth leaves', 'thotakura', 'thandu keerai', 'chaulai'], 'తోటకూర', 'தண்டுக்கீரை', 'चौलाई'),
  C015: v(['cabbage', 'patta gobi', 'muttaikose'], 'క్యాబేజీ', 'முட்டைக்கோஸ்', 'पत्ता गोभी'),
  C019: v(['drumstick leaves', 'moringa leaves', 'munagaku', 'murungai keerai'], 'మునగాకు', 'முருங்கைக்கீரை', 'सहजन के पत्ते'),
  C020: v(['fenugreek leaves', 'methi leaves', 'menthikura', 'vendhaya keerai'], 'మెంతికూర', 'வெந்தயக்கீரை', 'मेथी'),
  C022: v(['gongura leaves', 'sorrel leaves', 'gongura', 'pulicha keerai'], 'గోంగూర', 'புளிச்சக்கீரை', 'अंबाड़ी'),
  C033: v(['spinach', 'palakura', 'palakoora', 'palak', 'pasalai keerai', 'keerai'], 'పాలకూర', 'பசலைக்கீரை', 'पालक'),
  // Vegetables
  D001: v(['ash gourd', 'boodida gummadikaya', 'poosanikai'], 'బూడిద గుమ్మడికాయ', 'பூசணிக்காய்', 'पेठा'),
  D004: v(['bitter gourd', 'kakarakaya', 'karela', 'pavakkai', 'hagalakai'], 'కాకరకాయ', 'பாகற்காய்', 'करेला'),
  D007: v(['bottle gourd', 'sorakaya', 'anapakaya', 'lauki', 'suraikkai', 'sorekai'], 'సొరకాయ', 'சுரைக்காய்', 'लौकी'),
  D031: v(['brinjal', 'eggplant', 'vankaya', 'baingan', 'kathirikai', 'badanekai'], 'వంకాయ', 'கத்திரிக்காய்', 'बैंगन'),
  D036: v(['cauliflower', 'phool gobi'], 'కాలీఫ్లవర్', 'காலிஃபிளவர்', 'फूलगोभी'),
  D039: v(['cluster beans', 'goruchikkudu', 'kothavarangai', 'gavar'], 'గోరుచిక్కుడు', 'கொத்தவரங்காய்', 'ग्वार फली'),
  D043: v(['cucumber', 'keera dosakaya', 'kheera', 'vellarikkai', 'southekai'], 'కీర దోసకాయ', 'வெள்ளரிக்காய்', 'खीरा'),
  D045: v(['yellow cucumber', 'dosakaya', 'dosakai'], 'దోసకాయ'),
  D046: v(['drumstick', 'munakkaya', 'munagakaya', 'mulakkada', 'murungakkai', 'nuggekai', 'sahjan'], 'మునక్కాయ', 'முருங்கைக்காய்', 'सहजन'),
  D047: v(['field beans', 'chikkudukaya', 'avarakkai', 'sem'], 'చిక్కుడుకాయ', 'அவரைக்காய்', 'सेम'),
  D049: v(['green beans', 'beans', 'french beans'], 'బీన్స్', 'பீன்ஸ்', 'फली'),
  D055: v(['ivy gourd', 'dondakaya', 'tindora', 'kovakkai', 'tondekai', 'kundru'], 'దొండకాయ', 'கோவைக்காய்', 'कुंदरू'),
  D056: v(['okra', 'ladies finger', 'bendakaya', 'bhindi', 'vendakkai', 'bendekai'], 'బెండకాయ', 'வெண்டைக்காய்', 'भिंडी'),
  D057: v(['raw mango', 'mamidikaya', 'mangai', 'green mango'], 'మామిడికాయ', 'மாங்காய்', 'कच्चा आम'),
  D061: v(['green peas', 'batani', 'pattani', 'matar'], 'పచ్చి బఠాణీ', 'பட்டாணி', 'मटर'),
  D063: v(['raw banana', 'aratikaya', 'vazhakkai', 'plantain green'], 'అరటికాయ', 'வாழைக்காய்', 'कच्चा केला'),
  D066: v(['pumpkin', 'gummadikaya', 'parangikai', 'kaddu'], 'గుమ్మడికాయ', 'பரங்கிக்காய்', 'कद्दू'),
  D068: v(['ridge gourd', 'beerakaya', 'turai', 'peerkangai', 'heerekai'], 'బీరకాయ', 'பீர்க்கங்காய்', 'तोरई'),
  D070: v(['snake gourd', 'potlakaya', 'pudalangai', 'chichinda'], 'పొట్లకాయ', 'புடலங்காய்', 'चिचिंडा'),
  D075: v(['tomato', 'tamata', 'thakkali', 'tamatar'], 'టమాటా', 'தக்காளி', 'टमाटर'),
  // Roots
  F001: v(['beetroot', 'chukandar'], 'బీట్‌రూట్', 'பீட்ரூட்', 'चुकंदर'),
  F002: v(['carrot', 'gajar'], 'క్యారెట్', 'கேரட்', 'गाजर'),
  F004: v(['colocasia', 'taro root', 'chamadumpa', 'arbi', 'seppankizhangu'], 'చామదుంప', 'சேப்பங்கிழங்கு', 'अरबी'),
  F006: v(['potato', 'bangaladumpa', 'aloo', 'urulaikizhangu', 'alugadde'], 'బంగాళాదుంప', 'உருளைக்கிழங்கு', 'आलू'),
  F013: v(['sweet potato', 'chilagadadumpa', 'sakkaravalli kizhangu', 'shakarkandi'], 'చిలగడదుంప', 'சர்க்கரைவள்ளிக்கிழங்கு', 'शकरकंद'),
  F017: v(['elephant yam', 'kanda gadda', 'karunai kizhangu', 'suran'], 'కంద', 'கருணைக்கிழங்கு', 'सूरन'),
  G014: v(['ginger', 'allam', 'inji', 'adrak'], 'అల్లం', 'இஞ்சி', 'अदरक'),
  G017: v(['onion', 'ullipaya', 'vengayam', 'pyaz', 'eerulli'], 'ఉల్లిపాయ', 'வெங்காயம்', 'प्याज़'),
  // Fruits
  E001: v(['apple', 'seb'], 'ఆపిల్', 'ஆப்பிள்', 'सेब'),
  E012: v(['banana', 'arati pandu', 'aratipandu', 'vazhaipazham', 'kela'], 'అరటిపండు', 'வாழைப்பழம்', 'केला'),
  E036: v(['mango', 'mamidi pandu', 'mambazham', 'aam'], 'మామిడి పండు', 'மாம்பழம்', 'आम'),
  E055: v(['pomegranate', 'danimma', 'mathulai', 'anar'], 'దానిమ్మ', 'மாதுளை', 'अनार'),
  // Nuts
  H007: v(['coconut', 'kobbari', 'thengai', 'nariyal', 'coconut fresh'], 'కొబ్బరి', 'தேங்காய்', 'नारियल'),
  H012: v(['peanut', 'groundnut', 'palli', 'verusenaga', 'verkadalai', 'moongphali'], 'వేరుశెనగ', 'வேர்க்கடலை', 'मूंगफली'),
  // Milk and eggs
  L001: v(['buffalo milk', 'gede palu', 'erumai paal'], 'గేదె పాలు', 'எருமைப்பால்', 'भैंस का दूध'),
  L002: v(['milk', 'cow milk', 'palu', 'paal', 'doodh', 'aavu palu'], 'పాలు', 'பால்', 'दूध'),
  L003: v(['paneer', 'cottage cheese indian'], 'పనీర్', 'பனீர்', 'पनीर'),
  M001: v(['egg', 'raw egg', 'kodi guddu', 'muttai'], 'కోడిగుడ్డు', 'முட்டை', 'अंडा'),
  M004: v(['egg', 'boiled egg', 'egg boiled', 'udikinchina guddu', 'avicha muttai'], 'ఉడికించిన గుడ్డు', 'அவித்த முட்டை', 'उबला अंडा'),
};

/** The same for plain staples whose best record is not in IFCT, by catalogue id. */
export const VERNACULAR_BY_ID: Record<string, Vernacular> = {
  'usda-171284': v(['curd', 'plain curd', 'dahi', 'perugu', 'thayir', 'mosaru', 'plain yogurt'], 'పెరుగు', 'தயிர்', 'दही'),
  'ifct-T013': v(['ghee', 'neyyi', 'nei', 'desi ghee'], 'నెయ్యి', 'நெய்', 'घी'),
  'ifct-I001': v(['jaggery', 'bellam', 'vellam', 'gur'], 'బెల్లం', 'வெல்லம்', 'गुड़'),
  'usda-169640': v(['honey', 'tene', 'shahad'], 'తేనె', 'தேன்', 'शहद'),
  'usda-169655': v(['sugar', 'white sugar', 'panchadara', 'chakkera', 'sakkarai', 'cheeni'], 'పంచదార', 'சர்க்கரை', 'चीनी'),
  'ifct-T005': v(['groundnut oil', 'peanut oil', 'palli nune', 'kadalai ennai'], 'వేరుశెనగ నూనె', 'கடலை எண்ணெய்', 'मूंगफली का तेल'),
  'ifct-T012': v(['sunflower oil', 'cooking oil'], 'పొద్దుతిరుగుడు నూనె', 'சூரியகாந்தி எண்ணெய்', 'सूरजमुखी तेल'),
};
