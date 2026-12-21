import { AT, IN, NI, d, plus, tempering, type Dish, type R } from './dishKit';

/**
 * Regional home dishes that were missing from the catalogue (Andhra and Telangana, Tamil Nadu, Karnataka, Kerala and
 * everyday North Indian sabzis). Same rules as dishes.ts: raw ingredients for one serving, cooked weight of that
 * serving, nutrition computed from IFCT 2017 / USDA. The gram amounts are FitMe's standard-recipe assumptions, so
 * every dish stays "pending_review" until a nutrition reviewer approves it.
 *
 * Names are the ones people type: Telugu, Tamil, Kannada, Malayalam and Hindi words in Latin letters are aliases of
 * one record, never separate records.
 */
const TN = 'Tamil Nadu';
const KA = 'Karnataka';
const KL = 'Kerala';
const CU = 'Curries';
const DA = 'Dals';
const CH = 'Chutneys and pickles';

/** Pappu: toor dal cooked with a vegetable, then tempered. */
const pappu = (veg: R): R => plus({ toorDal: 30, garlic: 1, redChilli: 0.5, turmeric: 0.2, salt: 0.8 }, tempering, veg);
/** Kura: vegetable cooked with onion, chilli powder and a tempering. */
const kura = (veg: R, oil = 5): R => plus({ onion: 20, redChilli: 1, turmeric: 0.2, salt: 0.8, mustardSeeds: 0.5, curryLeaves: 0.5, oil }, veg);
/** Vepudu: vegetable fried in a little oil. */
const vepudu = (veg: R, oil = 8): R => plus({ redChilli: 1, garlic: 1, turmeric: 0.2, salt: 0.7, curryLeaves: 0.5, oil }, veg);
/** Pachadi: roasted vegetable ground with chillies, tamarind and garlic (a spoon or two per meal). */
const pachadi = (veg: R, oil = 4): R => plus({ greenChilli: 2, garlic: 1, tamarind: 1, cumin: 0.3, uradDal: 1, mustardSeeds: 0.3, salt: 0.7, oil }, veg);
/** Poriyal / palya / thoran: steamed vegetable with coconut and a tempering. */
const poriyal = (veg: R, coconut = 8): R => plus({ coconut, uradDal: 1, greenChilli: 1, salt: 0.6 }, tempering, veg);

export const REGIONAL_DISHES: Dish[] = [
  // ---------- Andhra and Telangana: pappu ----------
  d('at-dosakaya-pappu', 'Dosakaya pappu', ['yellow cucumber dal', 'dosakai pappu', 'dosakaaya pappu', 'vellarikka paruppu'], AT, DA, IN, 'katori', 150, pappu({ yellowCucumber: 60 }), { te: 'దోసకాయ పప్పు', hi: 'दोसकाय दाल', ta: 'வெள்ளரிக்காய் பருப்பு' }),
  d('at-mamidikaya-pappu', 'Mamidikaya pappu', ['raw mango dal', 'mamidi pappu', 'mango dal', 'mangai paruppu', 'pachi mamidikaya pappu'], AT, DA, IN, 'katori', 150, pappu({ rawMango: 35 }), { te: 'మామిడికాయ పప్పు', hi: 'कच्चे आम की दाल', ta: 'மாங்காய் பருப்பு' }),
  d('at-beerakaya-pappu', 'Beerakaya pappu', ['ridge gourd dal', 'peerkangai paruppu', 'turai dal'], AT, DA, IN, 'katori', 150, pappu({ ridgeGourd: 60 }), { te: 'బీరకాయ పప్పు', hi: 'तोरई दाल', ta: 'பீர்க்கங்காய் பருப்பு' }),
  d('at-sorakaya-pappu', 'Sorakaya pappu', ['bottle gourd dal', 'anapakaya pappu', 'lauki dal', 'suraikkai paruppu'], AT, DA, IN, 'katori', 150, pappu({ bottleGourd: 60 }), { te: 'సొరకాయ పప్పు', hi: 'लौकी दाल', ta: 'சுரைக்காய் பருப்பு' }),
  d('at-thotakura-pappu', 'Thotakura pappu', ['amaranth dal', 'thotakoora pappu', 'chaulai dal', 'thandu keerai paruppu'], AT, DA, IN, 'katori', 150, pappu({ amaranth: 50 }), { te: 'తోటకూర పప్పు', hi: 'चौलाई दाल', ta: 'தண்டுக்கீரை பருப்பு' }),
  d('at-menthikura-pappu', 'Menthikura pappu', ['methi dal', 'fenugreek leaves dal', 'menthi kura pappu', 'dal methi', 'vendhaya keerai paruppu'], AT, DA, IN, 'katori', 150, pappu({ methi: 35 }), { te: 'మెంతికూర పప్పు', hi: 'मेथी दाल', ta: 'வெந்தயக்கீரை பருப்பு' }),
  d('at-munagaku-pappu', 'Munagaku pappu', ['drumstick leaves dal', 'moringa dal', 'mulagaku pappu', 'murungai keerai paruppu'], AT, DA, IN, 'katori', 150, pappu({ drumstickLeaves: 25 }), { te: 'మునగాకు పప్పు', hi: 'सहजन पत्ते की दाल', ta: 'முருங்கைக்கீரை பருப்பு' }),
  d('at-pappu-charu', 'Pappu charu', ['pappucharu', 'dal rasam', 'andhra sambar', 'paruppu rasam', 'pappu pulusu'], AT, DA, IN, 'katori', 150, plus({ toorDal: 14, onion: 15, tomato: 20, drumstick: 10, tamarind: 3, redChilli: 0.5, coriander: 1, salt: 1 }, tempering), { te: 'పప్పు చారు', hi: 'पप्पु चारु', ta: 'பருப்பு ரசம்' }),

  // ---------- Andhra and Telangana: kura (curries) ----------
  d('at-tomato-curry', 'Tomato curry', ['tomato kura', 'tamata kura', 'tomato koora', 'thakkali kuzhambu', 'thakkali curry', 'tamatar ki sabzi', 'tomato gojju'], AT, CU, IN, 'katori', 150, kura({ tomato: 130, onion: 15, coriander: 2 }, 6), { te: 'టమాటా కూర', hi: 'टमाटर की सब्ज़ी', ta: 'தக்காளி குழம்பு' }),
  d('at-vankaya-kura', 'Vankaya kura', ['brinjal curry', 'eggplant curry', 'vankaya koora', 'vankaya curry', 'baingan ki sabzi', 'kathirikai curry', 'badanekai palya'], AT, CU, IN, 'katori', 150, kura({ brinjal: 130 }, 8), { te: 'వంకాయ కూర', hi: 'बैंगन की सब्ज़ी', ta: 'கத்திரிக்காய் கறி' }),
  d('at-vankaya-tomato', 'Vankaya tomato curry', ['brinjal tomato curry', 'baingan tamatar', 'kathirikai thakkali'], AT, CU, IN, 'katori', 150, kura({ brinjal: 90, tomato: 45 }, 7), { te: 'వంకాయ టమాటా కూర', hi: 'बैंगन टमाटर', ta: 'கத்திரிக்காய் தக்காளி கறி' }),
  d('at-aloo-curry', 'Aloo curry', ['potato curry', 'bangaladumpa kura', 'bangala dumpa curry', 'aloo kura', 'aloo sabzi', 'urulaikizhangu curry', 'batata bhaji', 'alugadde palya'], AT, CU, IN, 'katori', 150, kura({ potato: 110, tomato: 10 }, 6), { te: 'బంగాళాదుంప కూర', hi: 'आलू की सब्ज़ी', ta: 'உருளைக்கிழங்கு கறி' }),
  d('at-tomato-potato-curry', 'Tomato potato curry', ['aloo tomato curry', 'potato tomato curry', 'aloo tamatar', 'bangaladumpa tomato curry', 'urulai thakkali'], AT, CU, IN, 'katori', 150, kura({ potato: 80, tomato: 50 }, 6), { te: 'బంగాళాదుంప టమాటా కూర', hi: 'आलू टमाटर की सब्ज़ी', ta: 'உருளைக்கிழங்கு தக்காளி கறி' }),
  d('at-munakkaya-tomato', 'Munakkaya tomato curry', ['drumstick tomato curry', 'mulakkada tomato curry', 'munagakaya tomato kura', 'munakkaya curry', 'drumstick curry', 'murungakkai curry', 'sahjan ki sabzi'], AT, CU, IN, 'katori', 150, kura({ drumstick: 70, tomato: 60 }, 6), { te: 'మునక్కాయ టమాటా కూర', hi: 'सहजन टमाटर की सब्ज़ी', ta: 'முருங்கைக்காய் தக்காளி கறி' }),
  d('at-cabbage-curry', 'Cabbage curry', ['cabbage kura', 'cabbage koora', 'patta gobi sabzi', 'band gobi', 'muttaikose kuzhambu'], AT, CU, IN, 'katori', 150, kura({ cabbage: 130, chanaDal: 5 }, 5), { te: 'క్యాబేజీ కూర', hi: 'पत्ता गोभी की सब्ज़ी', ta: 'முட்டைக்கோஸ் கறி' }),
  d('at-sorakaya-curry', 'Sorakaya curry', ['bottle gourd curry', 'sorakaya kura', 'anapakaya kura', 'lauki ki sabzi', 'lauki sabzi', 'doodhi sabzi', 'suraikkai curry', 'sorekayi palya'], AT, CU, IN, 'katori', 150, kura({ bottleGourd: 130, tomato: 15 }, 5), { te: 'సొరకాయ కూర', hi: 'लौकी की सब्ज़ी', ta: 'சுரைக்காய் கறி' }),
  d('at-beerakaya-curry', 'Beerakaya curry', ['ridge gourd curry', 'beerakaya kura', 'turai sabzi', 'tori ki sabzi', 'peerkangai curry', 'heerekai palya'], AT, CU, IN, 'katori', 150, kura({ ridgeGourd: 135 }, 5), { te: 'బీరకాయ కూర', hi: 'तोरई की सब्ज़ी', ta: 'பீர்க்கங்காய் கறி' }),
  d('at-dosakaya-curry', 'Dosakaya curry', ['yellow cucumber curry', 'dosakaya kura', 'dosakaya koora', 'southekai palya'], AT, CU, IN, 'katori', 150, kura({ yellowCucumber: 130 }, 5), { te: 'దోసకాయ కూర', hi: 'दोसकाय की सब्ज़ी', ta: 'வெள்ளரிக்காய் கறி' }),
  d('at-potlakaya-curry', 'Potlakaya curry', ['snake gourd curry', 'potlakaya kura', 'chichinda sabzi', 'pudalangai curry', 'padavalakai palya'], AT, CU, IN, 'katori', 150, kura({ snakeGourd: 130, milk: 10 }, 5), { te: 'పొట్లకాయ కూర', hi: 'चिचिंडा की सब्ज़ी', ta: 'புடலங்காய் கறி' }),
  d('at-gummadikaya-curry', 'Gummadikaya curry', ['pumpkin curry', 'gummadikaya kura', 'kaddu ki sabzi', 'parangikai curry', 'kumbalakayi palya'], AT, CU, IN, 'katori', 150, kura({ pumpkin: 130, jaggery: 3 }, 5), { te: 'గుమ్మడికాయ కూర', hi: 'कद्दू की सब्ज़ी', ta: 'பரங்கிக்காய் கறி' }),
  d('at-chikkudukaya-curry', 'Chikkudukaya curry', ['broad beans curry', 'field beans curry', 'chikkudu kura', 'sem ki sabzi', 'avarakkai curry', 'avarekai palya'], AT, CU, IN, 'katori', 150, kura({ fieldBeans: 120, tomato: 20 }, 6), { te: 'చిక్కుడుకాయ కూర', hi: 'सेम की सब्ज़ी', ta: 'அவரைக்காய் கறி' }),
  d('at-dondakaya-curry', 'Dondakaya curry', ['ivy gourd curry', 'dondakaya kura', 'tindora curry', 'kundru ki sabzi', 'kovakkai curry', 'tondekayi palya'], AT, CU, IN, 'katori', 150, kura({ ivyGourd: 125, peanuts: 4 }, 6), { te: 'దొండకాయ కూర', hi: 'कुंदरू की सब्ज़ी', ta: 'கோவைக்காய் கறி' }),
  d('at-thotakura-fry', 'Thotakura vepudu', ['amaranth fry', 'thotakura fry', 'chaulai saag', 'thandu keerai poriyal'], AT, CU, IN, 'katori', 100, vepudu({ amaranth: 110, onion: 15 }, 5), { te: 'తోటకూర వేపుడు', hi: 'चौलाई का साग', ta: 'தண்டுக்கீரை பொரியல்' }),
  d('at-palakura-curry', 'Palakura curry', ['spinach curry', 'palak sabzi', 'palakura kura', 'keerai kadayal', 'pasalai keerai masiyal'], AT, CU, IN, 'katori', 150, kura({ spinach: 130, tomato: 20 }, 5), { te: 'పాలకూర కూర', hi: 'पालक की सब्ज़ी', ta: 'பசலைக்கீரை மசியல்' }),
  d('at-bendakaya-pulusu', 'Bendakaya pulusu', ['okra tamarind curry', 'bhindi pulusu', 'vendakkai puli kuzhambu', 'bendekai gojju'], AT, CU, IN, 'katori', 150, kura({ okra: 70, tomato: 15, tamarind: 6, jaggery: 3 }, 6), { te: 'బెండకాయ పులుసు', hi: 'भिंडी पुलुसु', ta: 'வெண்டைக்காய் புளிக்குழம்பு' }),
  d('at-kodiguddu-pulusu', 'Kodi guddu pulusu', ['egg pulusu', 'egg tamarind curry', 'muttai puli kuzhambu'], AT, CU, IN, 'katori', 180, kura({ egg: 50, onion: 15, tomato: 20, tamarind: 6 }, 8), { te: 'కోడిగుడ్డు పులుసు', hi: 'अंडा पुलुसु', ta: 'முட்டை புளிக்குழம்பு' }),

  // ---------- Andhra and Telangana: vepudu (fries) ----------
  d('at-beans-fry', 'Beans fry', ['beans vepudu', 'green beans fry', 'french beans fry', 'beans fry curry', 'beans varuval', 'beans sabzi'], AT, CU, IN, 'katori', 100, vepudu({ beans: 110, onion: 10 }), { te: 'బీన్స్ వేపుడు', hi: 'बीन्स फ्राई', ta: 'பீன்ஸ் வறுவல்' }),
  d('at-kakarakaya-fry', 'Kakarakaya fry', ['bitter gourd fry', 'kakarakaya vepudu', 'karela fry', 'karela sabzi', 'pavakkai varuval', 'pavakkai fry', 'hagalakai palya'], AT, CU, IN, 'katori', 90, vepudu({ bitterGourd: 110, onion: 15 }, 10), { te: 'కాకరకాయ వేపుడు', hi: 'करेला फ्राई', ta: 'பாகற்காய் வறுவல்' }),
  d('at-aratikaya-fry', 'Aratikaya fry', ['raw banana fry', 'aratikaya vepudu', 'plantain fry', 'vazhakkai varuval', 'vazhakkai poriyal', 'kacche kele ki sabzi', 'balekai palya'], AT, CU, IN, 'katori', 100, vepudu({ rawBanana: 100 }, 9), { te: 'అరటికాయ వేపుడు', hi: 'कच्चे केले की सब्ज़ी', ta: 'வாழைக்காய் வறுவல்' }),
  d('at-chamadumpa-fry', 'Chamadumpa fry', ['colocasia fry', 'chama dumpa vepudu', 'arbi fry', 'taro root fry', 'seppankizhangu varuval', 'seppankizhangu fry'], AT, CU, IN, 'katori', 100, vepudu({ colocasia: 100, rice: 2 }, 10), { te: 'చామదుంప వేపుడు', hi: 'अरबी फ्राई', ta: 'சேப்பங்கிழங்கு வறுவல்' }),
  d('at-vankaya-fry', 'Vankaya fry', ['brinjal fry', 'vankaya vepudu', 'baingan fry', 'kathirikai varuval', 'eggplant fry'], AT, CU, IN, 'katori', 100, vepudu({ brinjal: 120 }, 11), { te: 'వంకాయ వేపుడు', hi: 'बैंगन फ्राई', ta: 'கத்திரிக்காய் வறுவல்' }),
  d('at-goruchikkudu-fry', 'Goruchikkudu fry', ['cluster beans fry', 'gavar fry', 'gawar phali', 'kothavarangai poriyal', 'gorikayi palya', 'goru chikkudu kura'], AT, CU, IN, 'katori', 100, vepudu({ clusterBeans: 100, dryCoconut: 3 }, 6), { te: 'గోరుచిక్కుడు వేపుడు', hi: 'ग्वार फली की सब्ज़ी', ta: 'கொத்தவரங்காய் பொரியல்' }),
  d('at-kodi-vepudu', 'Kodi vepudu', ['chicken fry', 'andhra chicken fry', 'chicken vepudu', 'kozhi varuval', 'chicken varuval', 'chicken dry fry'], AT, CU, IN, 'serving', 120, vepudu({ chickenThigh: 140, onion: 25, ginger: 3, garlic: 3 }, 12), { te: 'కోడి వేపుడు', hi: 'चिकन फ्राई', ta: 'கோழி வறுவல்' }),

  // ---------- Andhra and Telangana: pachadi ----------
  d('at-tomato-pachadi', 'Tomato pachadi', ['tomato roti pachadi', 'tamata pachadi', 'andhra tomato chutney'], AT, CH, IN, 'katori', 50, pachadi({ tomato: 65, redChilli: 1 }, 5), { te: 'టమాటా పచ్చడి', hi: 'टमाटर पचड़ी', ta: 'தக்காளி பச்சடி' }),
  d('at-dosakaya-pachadi', 'Dosakaya pachadi', ['yellow cucumber chutney', 'dosakaya chutney', 'dosakaya roti pachadi'], AT, CH, IN, 'katori', 50, pachadi({ yellowCucumber: 40, sesame: 1 }), { te: 'దోసకాయ పచ్చడి', hi: 'दोसकाय पचड़ी', ta: 'வெள்ளரிக்காய் துவையல்' }),
  d('at-vankaya-pachadi', 'Vankaya pachadi', ['brinjal chutney', 'roasted brinjal chutney', 'vankaya chutney', 'kathirikai thogayal', 'eggplant chutney'], AT, CH, IN, 'katori', 50, pachadi({ brinjal: 55, coriander: 2 }), { te: 'వంకాయ పచ్చడి', hi: 'बैंगन पचड़ी', ta: 'கத்திரிக்காய் துவையல்' }),
  d('at-allam-pachadi', 'Allam pachadi', ['ginger chutney', 'allam chutney', 'inji thogayal', 'adrak chutney', 'shunti chutney'], AT, CH, IN, 'serving', 30, { ginger: 8, tamarind: 4, jaggery: 8, redChilli: 2, uradDal: 1, oil: 3, salt: 0.6 }, { te: 'అల్లం పచ్చడి', hi: 'अदरक की चटनी', ta: 'இஞ்சி துவையல்' }),
  d('at-beerakaya-pachadi', 'Beerakaya pachadi', ['ridge gourd chutney', 'beerakaya chutney', 'peerkangai thogayal', 'heerekai chutney'], AT, CH, IN, 'katori', 50, pachadi({ ridgeGourd: 60, sesame: 1 }), { te: 'బీరకాయ పచ్చడి', hi: 'तोरई की चटनी', ta: 'பீர்க்கங்காய் துவையல்' }),
  d('at-sorakaya-pachadi', 'Sorakaya pachadi', ['bottle gourd chutney', 'lauki chutney', 'anapakaya pachadi', 'suraikkai thogayal'], AT, CH, IN, 'katori', 50, pachadi({ bottleGourd: 55, sesame: 1 }), { te: 'సొరకాయ పచ్చడి', hi: 'लौकी की चटनी', ta: 'சுரைக்காய் துவையல்' }),
  d('at-mamidikaya-pachadi', 'Mamidikaya pachadi', ['raw mango chutney', 'mamidikaya chutney', 'mamidi kobbari pachadi', 'mangai thogayal', 'kacche aam ki chutney'], AT, CH, IN, 'serving', 30, { rawMango: 22, coconut: 5, redChilli: 1.5, oil: 3, mustardSeeds: 0.4, salt: 0.6 }, { te: 'మామిడికాయ పచ్చడి', hi: 'कच्चे आम की चटनी', ta: 'மாங்காய் துவையல்' }),
  d('at-nuvvula-pachadi', 'Nuvvula pachadi', ['sesame chutney', 'til chutney', 'ellu thogayal'], AT, CH, IN, 'serving', 30, { sesame: 9, tamarind: 2, redChilli: 1.5, garlic: 1, jaggery: 1, oil: 2, salt: 0.6 }, { te: 'నువ్వుల పచ్చడి', hi: 'तिल की चटनी', ta: 'எள்ளு துவையல்' }),
  d('at-perugu-pachadi', 'Perugu pachadi', ['curd pachadi', 'thayir pachadi', 'onion raita', 'mosaru bajji', 'curd raita'], AT, CH, IN, 'katori', 120, { curd: 90, onion: 15, tomato: 10, greenChilli: 1, coriander: 1, oil: 1, mustardSeeds: 0.3, salt: 0.6 }, { te: 'పెరుగు పచ్చడి', hi: 'रायता', ta: 'தயிர் பச்சடி' }, { state: 'raw', method: 'Mixed, not cooked' }),
  d('at-jonna-sangati', 'Jonna sangati', ['jowar ball', 'jonna sankati', 'jonna mudda', 'cholam kali'], AT, 'Rice dishes', IN, 'piece', 200, { jowar: 45, rice: 10, salt: 0.5 }, { te: 'జొన్న సంగటి', ta: 'சோளக் களி' }),

  // ---------- Tamil Nadu ----------
  d('tn-keerai-kootu', 'Keerai kootu', ['spinach kootu', 'greens kootu', 'keerai koottu', 'palak kootu'], TN, CU, IN, 'katori', 150, plus({ spinach: 80, moongDal: 18, coconut: 8, cumin: 0.5, salt: 0.8 }, tempering), { ta: 'கீரை கூட்டு', te: 'పాలకూర కూటు', hi: 'पालक कूटू' }),
  d('tn-keerai-poriyal', 'Keerai poriyal', ['greens poriyal', 'spinach poriyal', 'keerai thoran', 'soppina palya', 'cheera thoran'], TN, CU, IN, 'katori', 100, poriyal({ amaranth: 110, onion: 10 }), { ta: 'கீரை பொரியல்', te: 'ఆకుకూర వేపుడు', hi: 'साग पोरियल' }),
  d('tn-carrot-poriyal', 'Carrot poriyal', ['carrot thoran', 'carrot palya', 'carrot fry', 'carrot kura', 'gajar ki sabzi'], TN, CU, IN, 'katori', 100, poriyal({ carrot: 95 }), { ta: 'கேரட் பொரியல்', te: 'క్యారెట్ వేపుడు', hi: 'गाजर की सब्ज़ी' }),
  d('tn-beetroot-poriyal', 'Beetroot poriyal', ['beetroot thoran', 'beetroot palya', 'beetroot fry', 'beetroot kura', 'chukandar ki sabzi'], TN, CU, IN, 'katori', 100, poriyal({ beetroot: 95 }), { ta: 'பீட்ரூட் பொரியல்', te: 'బీట్‌రూట్ వేపుడు', hi: 'चुकंदर की सब्ज़ी' }),
  d('tn-mixed-poriyal', 'Mixed vegetable poriyal', ['vegetable poriyal', 'mixed veg poriyal', 'vegetable thoran', 'vegetable palya', 'poriyal', 'palya'], TN, CU, IN, 'katori', 100, poriyal({ carrot: 30, beans: 35, cabbage: 30 }), { ta: 'காய்கறி பொரியல்', te: 'కూరగాయల వేపుడు', hi: 'मिक्स वेज पोरियल' }),
  d('tn-paruppu-usili', 'Beans paruppu usili', ['paruppu usili', 'beans usili', 'nuchinunde palya'], TN, CU, IN, 'katori', 110, plus({ beans: 70, toorDal: 12, chanaDal: 10, redChilli: 1, salt: 0.8, oil: 4 }, tempering), { ta: 'பருப்பு உசிலி', te: 'బీన్స్ పప్పు ఉసిలి' }),
  d('tn-vatha-kuzhambu', 'Vatha kuzhambu', ['kara kuzhambu', 'puli kuzhambu', 'vathal kuzhambu', 'kuzhambu', 'kulambu', 'tamarind curry'], TN, CU, IN, 'katori', 150, { onion: 25, garlic: 5, tomato: 20, tamarind: 8, toorDal: 2, redChilli: 2, fenugreekSeeds: 0.3, jaggery: 2, oil: 9, salt: 1.2 }, { ta: 'வத்தக் குழம்பு', te: 'వత్త కుళంబు' }),
  d('tn-poondu-kuzhambu', 'Poondu kuzhambu', ['garlic kuzhambu', 'garlic curry', 'vellulli pulusu'], TN, CU, IN, 'katori', 150, { garlic: 20, onion: 25, tomato: 20, tamarind: 8, redChilli: 2, oil: 10, salt: 1.2 }, { ta: 'பூண்டு குழம்பு', te: 'వెల్లుల్లి పులుసు' }),
  d('tn-tomato-thokku', 'Tomato thokku', ['thakkali thokku', 'tomato pickle', 'tomato nilava pachadi', 'tomato relish'], TN, CH, IN, 'serving', 30, { tomato: 55, tamarind: 1, redChilli: 2, garlic: 2, fenugreekSeeds: 0.2, oil: 7, mustardSeeds: 0.4, salt: 1 }, { ta: 'தக்காளி தொக்கு', te: 'టమాటా తొక్కు', hi: 'टमाटर थोक्कु' }),
  d('tn-sundal', 'Chickpea sundal', ['sundal', 'konda kadalai sundal', 'senagala guggillu', 'guggillu', 'kadale usli', 'chana sundal'], TN, 'Snacks', IN, 'katori', 100, plus({ chickpeas: 38, coconut: 8, greenChilli: 1, salt: 0.7 }, tempering), { ta: 'கொண்டைக்கடலை சுண்டல்', te: 'శనగల గుగ్గిళ్ళు', hi: 'चना सुंडल' }),
  d('tn-murungakkai-sambar', 'Drumstick sambar', ['murungakkai sambar', 'munakkaya sambar', 'mulakkada sambar', 'nuggekai sambar'], TN, 'Curries', IN, 'katori', 150, plus({ toorDal: 16, drumstick: 40, onion: 12, tomato: 15, tamarind: 3, redChilli: 0.5, coriander: 1, salt: 1 }, tempering), { ta: 'முருங்கைக்காய் சாம்பார்', te: 'మునక్కాయ సాంబార్', hi: 'सहजन सांभर' }),
  d('tn-urulai-podimas', 'Potato podimas', ['urulaikizhangu podimas', 'urulai podimas', 'poori kizhangu masala', 'potato masala'], TN, CU, IN, 'katori', 130, poriyal({ potato: 105, onion: 15, turmeric: 0.2 }, 4), { ta: 'உருளைக்கிழங்கு பொடிமாஸ்', te: 'ఆలూ మసాలా', hi: 'आलू मसाला' }),

  // ---------- Karnataka ----------
  d('ka-akki-roti', 'Akki roti', ['akki rotti', 'rice flour roti', 'biyyam rotte', 'arisi rotti', 'chawal ki roti'], KA, 'Breads', IN, 'piece', 100, { rice: 45, onion: 15, carrot: 8, coconut: 4, greenChilli: 1, oil: 5, salt: 0.6 }, { te: 'బియ్యపు రొట్టె', hi: 'अक्की रोटी', ta: 'அக்கி ரொட்டி' }),
  d('ka-kosambari', 'Kosambari', ['koshambari', 'kosambri', 'hesaru bele kosambari', 'moong dal salad', 'vadapappu', 'cucumber moong salad'], KA, 'Salads', IN, 'katori', 100, { moongDal: 20, cucumber: 35, carrot: 10, coconut: 6, lemon: 3, coriander: 2, oil: 1.5, mustardSeeds: 0.3, salt: 0.6 }, { te: 'కోసంబరి', hi: 'कोसंबरी', ta: 'கோசம்பரி' }, { state: 'raw', method: 'Soaked dal, not cooked' }),
  d('ka-vangi-bath', 'Vangi bath', ['vangibath', 'brinjal rice', 'vankaya annam', 'kathirikai sadam'], KA, 'Rice dishes', IN, 'plate', 250, plus({ rice: 60, brinjal: 60, peanuts: 5, dryCoconut: 4, tamarind: 2, redChilli: 1, oil: 7, salt: 1.2 }, tempering), { te: 'వంకాయ అన్నం', hi: 'वांगी भात', ta: 'கத்திரிக்காய் சாதம்' }),
  d('ka-soppu-saaru', 'Soppu saaru', ['greens saaru', 'soppina saaru', 'bassaru', 'massoppu', 'greens rasam'], KA, CU, IN, 'katori', 150, plus({ spinach: 60, toorDal: 14, onion: 10, coconut: 5, tamarind: 2, garlic: 1, salt: 0.9 }, tempering), { te: 'ఆకుకూర చారు', hi: 'सोप्पु सारु' }),
  d('ka-huruli-saaru', 'Horse gram saaru', ['huruli saaru', 'ulava charu', 'ulavacharu', 'kollu rasam', 'kulthi dal', 'horse gram rasam', 'hurali saaru'], KA, DA, IN, 'katori', 150, plus({ horseGram: 25, onion: 10, tamarind: 3, garlic: 2, redChilli: 1, salt: 1 }, tempering), { te: 'ఉలవచారు', hi: 'कुल्थी दाल', ta: 'கொள்ளு ரசம்' }),

  // ---------- Kerala ----------
  d('kl-olan', 'Olan', ['ash gourd coconut milk curry', 'kumbalanga olan'], KL, CU, IN, 'katori', 150, { ashGourd: 90, cowpea: 12, coconutMilk: 35, greenChilli: 2, curryLeaves: 0.5, oil: 2, salt: 0.8 }, { ta: 'ஓலன்', te: 'ఓలన్', hi: 'ओलन' }),
  d('kl-erissery', 'Erissery', ['erisseri', 'pumpkin erissery', 'mathanga erissery', 'chena erissery', 'elisseri'], KL, CU, IN, 'katori', 150, plus({ pumpkin: 70, yam: 20, cowpea: 12, coconut: 18, cumin: 0.3, turmeric: 0.2, salt: 0.8 }, tempering), { ta: 'எரிசேரி', te: 'ఎరిస్సేరి', hi: 'एरिस्सेरी' }),
  d('kl-mixed-thoran', 'Thoran', ['kerala thoran', 'payar thoran', 'thoran vegetable', 'upperi'], KL, CU, IN, 'katori', 100, poriyal({ beans: 45, cabbage: 45, onion: 8, turmeric: 0.2 }, 14), { ta: 'தோரன்', te: 'తోరన్', hi: 'थोरन' }),
  d('kl-kalan', 'Kaalan', ['kalan', 'kurukku kalan', 'yam yogurt curry'], KL, CU, IN, 'katori', 150, plus({ rawBanana: 30, yam: 35, curd: 60, coconut: 15, pepper: 0.5, fenugreekSeeds: 0.2, salt: 0.8 }, tempering), { ta: 'காளன்', te: 'కాళన్' }),
  d('kl-pulissery', 'Pulissery', ['moru curry', 'mor curry', 'pulisseri', 'kerala buttermilk curry'], KL, CU, IN, 'katori', 150, plus({ curd: 75, ashGourd: 40, coconut: 12, cumin: 0.3, turmeric: 0.2, salt: 0.8 }, tempering), { ta: 'புளிசேரி', te: 'పులిస్సేరి' }),
  d('kl-kadala-curry', 'Kadala curry', ['black chana curry', 'kala chana curry', 'kerala chickpea curry', 'karuppu kadalai curry', 'nalla senagala kura'], KL, CU, IN, 'katori', 150, plus({ blackChana: 35, onion: 20, tomato: 10, coconut: 12, coriander: 1, redChilli: 1, salt: 0.9, oil: 2 }, tempering), { ta: 'கருப்பு கொண்டைக்கடலை கறி', te: 'నల్ల శనగల కూర', hi: 'काला चना करी' }),
  d('kl-parippu-curry', 'Kerala parippu curry', ['parippu curry', 'parippu', 'moong dal coconut curry'], KL, DA, IN, 'katori', 150, plus({ moongDal: 28, coconut: 10, cumin: 0.3, ghee: 2, salt: 0.8 }, tempering), { ta: 'கேரளா பருப்பு கறி', te: 'కేరళ పప్పు' }),
  d('kl-veg-stew', 'Vegetable stew', ['ishtu', 'kerala stew', 'veg stew', 'vegetable ishtoo'], KL, CU, IN, 'katori', 180, { potato: 45, carrot: 25, beans: 20, greenPeas: 15, onion: 20, coconutMilk: 55, ginger: 2, greenChilli: 1, oil: 3, salt: 0.9 }, { ta: 'காய்கறி ஸ்டியூ', te: 'వెజిటబుల్ స్ట్యూ', hi: 'वेज स्टू' }),
  d('kl-kappa', 'Kappa (boiled tapioca)', ['kappa', 'boiled tapioca', 'maravalli kizhangu', 'karra pendalam', 'cassava boiled', 'kappa puzhukku'], KL, 'Breakfast', IN, 'plate', 200, { cassava: 180, coconut: 8, salt: 0.8 }, { ta: 'மரவள்ளிக்கிழங்கு', te: 'కర్ర పెండలం' }),
  d('kl-mezhukkupuratti', 'Mezhukkupuratti', ['beans mezhukkupuratti', 'payar mezhukkupuratti', 'kerala stir fry'], KL, CU, IN, 'katori', 100, { beans: 95, onion: 12, garlic: 2, redChilli: 1, oil: 6, salt: 0.7 }, { ta: 'மெழுக்குப்புரட்டி' }),

  // ---------- Everyday North Indian ----------
  d('ni-aloo-methi', 'Aloo methi', ['methi aloo', 'potato fenugreek curry'], NI, CU, IN, 'katori', 130, { potato: 85, methi: 40, oil: 7, garlic: 2, cumin: 0.5, salt: 0.7 }, { hi: 'आलू मेथी', te: 'ఆలూ మెంతికూర', ta: 'உருளை வெந்தயக்கீரை' }),
  d('ni-aloo-palak', 'Aloo palak', ['palak aloo', 'potato spinach curry'], NI, CU, IN, 'katori', 150, { potato: 60, spinach: 80, onion: 15, tomato: 15, oil: 7, garlic: 2, salt: 0.8 }, { hi: 'आलू पालक', te: 'ఆలూ పాలకూర', ta: 'உருளை பசலைக்கீரை' }),
  d('ni-aloo-baingan', 'Aloo baingan', ['potato brinjal curry', 'aloo vankaya kura', 'vankaya bangaladumpa kura'], NI, CU, IN, 'katori', 150, { potato: 60, brinjal: 75, onion: 10, tomato: 20, oil: 8, salt: 0.8 }, { hi: 'आलू बैंगन', te: 'ఆలూ వంకాయ కూర', ta: 'உருளை கத்திரிக்காய் கறி' }),
  d('ni-gajar-matar', 'Gajar matar', ['carrot peas curry', 'carrot peas sabzi'], NI, CU, IN, 'katori', 130, { carrot: 75, greenPeas: 45, oil: 6, ginger: 1, cumin: 0.4, salt: 0.7 }, { hi: 'गाजर मटर', te: 'క్యారెట్ బఠాణీ కూర', ta: 'கேரட் பட்டாணி கறி' }),
  d('ni-lobia', 'Lobia masala', ['lobia curry', 'black eyed pea curry', 'bobbarlu kura', 'karamani kuzhambu', 'alasande saaru', 'chawli curry'], NI, CU, IN, 'katori', 150, { cowpea: 32, onion: 20, tomato: 25, ginger: 2, garlic: 2, oil: 6, salt: 0.9 }, { hi: 'लोबिया मसाला', te: 'బొబ్బర్ల కూర', ta: 'காராமணி குழம்பு' }),
  d('ni-panchmel-dal', 'Panchmel dal', ['mixed dal', 'panchratna dal', 'five lentil dal'], NI, DA, IN, 'katori', 150, { toorDal: 8, moongDal: 7, masoorDal: 6, chanaDal: 6, uradDal: 4, onion: 10, tomato: 12, ghee: 5, salt: 0.8 }, { hi: 'पंचमेल दाल', te: 'మిశ్రమ పప్పు', ta: 'கலவை பருப்பு' }),
];
