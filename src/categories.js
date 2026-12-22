// Parduotuvės skyriai – tokia tvarka, kokia einama per parduotuvę
export const CATS = [
  'Daržovės ir vaisiai', 'Duona ir kepiniai', 'Mėsa ir žuvis', 'Pienas ir kiaušiniai', 'Bakalėja',
  'Šaldyti produktai', 'Saldumynai ir užkandžiai', 'Gėrimai', 'Buitis', 'Higiena', 'Vaikui', 'Katinui', 'Kita'
]

export const norm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

// Žodžių pradžios (be lietuviškų raidžių). Taisyklių tvarka svarbi: tikrinama nuo viršaus.
const RULES = [
  ['Katinui', 'katin|kate\\b|katei|kates\\b|kaciu|kraik'],
  ['Higiena', 'tualet|sampun|muil|dantu|dezodor|skutim|iklot|tampon'],
  ['Buitis', 'sluost|kempin|ranksl|siuksl|servet|skalb|plovik|indu\\b|degik|angl|kedro|lentel|termometr|folij|zvak|baterij|lemput'],
  ['Gėrimai', 'sul[tc]|cola|kola\\b|fant|sprait|sprite|gerim|vanduo|vandens|alus|alaus|vynas|vyno\\b|vynuk|prose[ck]|sampan|gira\\b|giros'],
  ['Šaldyti produktai', 'saldyt|ledai|ledu\\b|koldun|virtin|vietin'],
  ['Bakalėja', 'konserv|padaz|kecup|ketc|majonez|garstyc|aliej|acto\\b|actas|drusk|pipir|prieskon|cinamon|cukr|milt|medus|medaus|ryzi|rizot|grik|makaron|pasta\\b|kruop|dribsn|tripsn|flop|kava|kavos|arbat|alyvuog|uogien'],
  ['Saldumynai ir užkandžiai', 'saldain|sokolad|sausain|cips|traskuc|riesut|guminuk|uzkand'],
  ['Duona ir kepiniai', 'duon|baton|bandel|pyrag|tort|lavas'],
  ['Mėsa ir žuvis', 'mesa|mesos|mesyc|vistien|vistos|kiaulien|jautien|kalakut|desr|kump|pastet|farsa|zuv|lasis|silk'],
  ['Pienas ir kiaušiniai', 'pien|varsk|jogurt|kefyr|grietin|sviest|suris|surio|suriu|sureli|kiausin'],
  ['Daržovės ir vaisiai', 'bulv|mork|pomidor|agurk|paprik|svogun|cesnak|kopust|kalafior|brokol|salot|spinat|rozmarin|krap|petrazol|avokad|obuol|banan|apelsin|mandarin|mandand|citrin|kriaus|vynuog|braski|spanguol|uog|gryb|pievagryb']
].map(([cat, words]) => [cat, new RegExp('\\b(?:' + words + ')')])

export const guessCategory = (name) => {
  const n = norm(name)
  return RULES.find(([, re]) => re.test(n))?.[0] || 'Kita'
}
