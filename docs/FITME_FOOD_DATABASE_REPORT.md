# FitMe food database report

21 December 2026. Counts come from building the catalogue twice with the same public files: with the live code (`19999a1`) and with this branch.

| | Live code | This branch |
|---|---|---|
| Foods | 13,296 | 13,372 |
| Dishes added | - | 76: Andhra and Telangana 43, Tamil Nadu 12, Kerala 10, North Indian 6, Karnataka 5 |
| Foods removed | - | 0. 3 older duplicates stay for past logs but are no longer offered in search |
| USDA survey foods with a wrong 0 g carbohydrate | 4,944 | 0 |
| Time per search (25 searches, average, on this Mac) | 0.41 ms | 0.26 ms |

## Sources

| Source | Foods | Licence |
|---|---|---|
| USDA SR Legacy | 6,808 | Public domain |
| USDA FNDDS (foods as eaten) | 5,278 | Public domain |
| Indian Food Composition Tables 2017 (NIN) | 514 | Credit to NIN. Check the terms for commercial use before launch |
| FitMe recipes, computed from IFCT and USDA | 370 | Own |
| USDA Foundation | 348 | Public domain |
| FitMe curated dishes | 54 | Own |

Open Food Facts products are looked up by barcode and were not part of this rebuild.

## Search before and after (country India, language Telugu, first result)

| Typed | Live code | This branch |
|---|---|---|
| tomato curry | Tomato rice | Tomato curry |
| sorakaya curry | Prawn curry | Sorakaya curry |
| beerakaya | Pear | Ridge gourd |
| dosakaya pappu | Mudda pappu | Dosakaya pappu |
| vankaya kura | Gutti vankaya curry | Vankaya kura |
| kandipappu | nothing | Toor dal (tadka) |
| munakkaya curry | Prawn curry | Munakkaya tomato curry |
| పెరుగు | Dahi vada | Yogurt, plain, whole milk |
| టమాటా కూర | Tomato rice | Tomato curry |
| సొరకాయ కూర | Prawn curry | Sorakaya curry |
| బీరకాయ | nothing | Ridge gourd |
| చపాతీలు | nothing | Chapati / roti |
| கத்தரிக்காய் பொரியல் | Beans poriyal | Vankaya kura |
| लौकी की सब्जी | nothing | Sorakaya curry |
| lauki sabzi | Cabbage poriyal | Sorakaya curry |
| rice | Rice kheer / payasam | White rice (cooked) |
| idli, bendakaya fry, சாம்பார், ragi mudde, gongura pachadi, avial, curd rice, chikken biryani | correct | correct (same) |
| दाल | Dal tadka | Toor dal (tadka) |

Weak spot seen: for "கத்தரிக்காய் பொரியல்" the brinjal curry comes first; there is no brinjal poriyal in the catalogue yet.

## How a change reaches people

1. Deploy the functions (new search).
2. Run the seed (`seed-foods.ts`): adds foods and names, repairs the carbohydrate values, writes the new index.

Both change production, so both wait for the owner. The seed was run twice on the emulator: first run 76 created and 4,944 repaired, second run 0 and 0.
