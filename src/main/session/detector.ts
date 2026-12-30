import type { UtteranceKind } from '@shared/types'

export interface Classification {
  kind: UtteranceKind
  /** high ⇒ may auto-trigger; low ⇒ shown as «Возможный вопрос» only. */
  confidence: 'high' | 'low'
}

// «Как вы» is small talk only when nothing but the greeting follows: «Как вы?», «Как вы себя чувствуете?», «How are you, John?».
// With anything else it opens a real question: «Как вы тестируете API?».
const GREETING_ENDS = String.raw`\s*(?:$|[.?!]|,(?:\s*[^\s,]+){1,2}\s*[.?!]?$)`
// The same goes for «Как у вас дела?»: «Как у вас дела с покрытием тестами?» is a question.
const HOW_ARE_YOU_FORMS = [
  String.raw`(?<!\p{L})как (?:(?:сегодня |сейчас )?у (?:вас|тебя)(?: (?:сегодня|сейчас|там))?|ваши|твои) дела(?: (?:сегодня|сейчас|вообще))?`,
  String.raw`(?<!\p{L})як (?:(?:сьогодні |зараз )?у (?:вас|тебе)(?: (?:сьогодні|зараз|там))?|ваші|твої) справи(?: (?:сьогодні|зараз|взагалі))?`,
  String.raw`\bhow are you(?: all| guys| both| everyone)?(?: doing| feeling| going| holding up| getting on)?(?: today| tonight| now| so far| over there| these days| this (?:morning|afternoon|evening))?`,
  String.raw`(?<!\p{L})как (?:вы|ты)(?: (?:сегодня|сейчас|там|сами|сам|сама|вообще))?(?: (?:себя чувствуете|себя чувствуешь|чувствуете себя|чувствуешь себя|поживаете|поживаешь|добрались|добрался|доехали|доехал|отдохнули|провели (?:выходные|время|отпуск)))?(?: (?:сегодня|сейчас|там))?`,
  String.raw`(?<!\p{L})як (?:ви|ти)(?: (?:сьогодні|зараз|там|самі|взагалі))?(?: (?:себе почуваєте|себе почуваєш|почуваєтесь|почуваєтеся|почуваєшся|почуваєте себе|поживаєте|поживаєш|дісталися|дістались|доїхали|відпочили|провели (?:вихідні|час|відпустку)))?(?: (?:сьогодні|зараз|там))?`,
  String.raw`(?<!\p{L})jak se(?: (?:dnes|dneska|teď|tady|vlastně))? (?:máte|máš|cítíte|cítíš|vede|daří)(?: (?:dnes|dneska|teď))?`,
  String.raw`(?<!\p{L})jak se(?: (?:dnes|dneska|ted|tady|vlastne))? (?:mate|mas|citite|citis|vede|dari)(?: (?:dnes|dneska|ted))?`,
  String.raw`(?<!\p{L})jak(?: (?:dnes|dneska))? (?:to jde|proběhl víkend|proběhla cesta|jste dorazil|jste dorazila|jsi dorazil|jsi dorazila)`
]
const HOW_ARE_YOU = HOW_ARE_YOU_FORMS.map((r) => new RegExp(r + GREETING_ENDS, 'u'))

const SMALL_TALK = [
  ...HOW_ARE_YOU,
  /\b(can you hear me|hear me ok|nice to meet|thank(s| you)|good (morning|afternoon|evening)|hello|hi there)\b/,
  /(как дела(?!\p{L}| со? )|меня слышно|слышите меня|приятно познакомиться|спасибо|добрый (день|вечер)|доброе утро|привет|здравствуйте)/u,
  /(як справи(?!\p{L}| (з|із|зі) )|мене чути|чуєте мене|приємно познайомитися|дякую|добрий (день|вечір)|доброго ранку|привіт|вітаю)/u,
  /(slyšíte(?: mě| nás)?|slyšíme(?: se)?|slyšíš mě|slysite(?: me| nas)?|slysime(?: se)?|vidíte (?:(?:teď|ted) )?(?:mě|nás|(?:moji |mou |naši )?obrazovku)|je (?:mě|nás|obrazovku) vidět|můžeme (?:pomalu )?(?:začít|pokračovat)|muzeme (?:pomalu )?(?:zacit|pokracovat)|jste připraven[ia]?|těší mě|tesi me|rád(?:a)? vás poznávám|děkuji|děkuju|díky|dekuji|dekuju|diky|dobrý (?:den|večer)|dobry (?:den|vecer)|dobré (?:ráno|odpoledne)|dobre (?:rano|odpoledne)|ahoj|zdravím|zdravim|na shledanou)/u
]

const FOLLOW_UP = [
  /^(and |so |but )?(why|what about|what if|how so|for example|such as|can you elaborate|elaborate|go deeper|tell me more|more details|in what way)\b/,
  /^(а |и |но )?(почему|зачем|что если|а если|например|подробнее|можно подробнее|раскройте|раскрой|поясните|в каком смысле|а как|а что)(?!\p{L})/u,
  /^(а |і |але )?(чому|навіщо|що якщо|а якщо|наприклад|детальніше|можна детальніше|розкрийте|поясніть|в якому сенсі|а як|а що)(?!\p{L})/u,
  /^(a |ale |no |tak |takže )?(proč|a proč|a co|co když|a co když|například|třeba|podrobněji|můžete to rozvést|rozveďte|vysvětlete (to )?blíž|v jakém smyslu|jak to myslíte|a jak|a jaký|a jaká|a jaké|a který|a která|a které)(?!\p{L})/u
]

const CODING = [
  /\b(write (a|the) (function|method|class|query|program)|implement|leetcode|algorithm|time complexity|space complexity|big o|refactor|debug this|reverse a|binary tree|linked list)\b/,
  /(напишите|напиши|реализуйте|реализуй) (функцию|метод|класс|запрос|алгоритм|код)|алгоритм|сложность (по времени|алгоритма)|асимптотик|связный список|бинарное дерево/,
  /(напишіть|напиши|реалізуйте|реалізуй) (функцію|метод|клас|запит|алгоритм|код)|алгоритм|складність|зв'язаний список|бінарне дерево/,
  /(napište|napiš|implementujte|implementuj|naimplementujte|naimplementuj|refaktorujte|odlaďte) (funkci|metodu|třídu|dotaz|algoritmus|kód)|časová složitost|paměťová složitost|prostorová složitost|spojový seznam|binární strom/u
]

const SCREEN = [
  /\b(on (the|my|your) screen|i('m| am) sharing|this code|look at (this|the code)|in this snippet|what does this (code|function) do)\b/,
  /(на экране|я расшарил|посмотрите на (код|экран)|этот код|в этом фрагменте|что делает (этот|эта) )/,
  /(на екрані|подивіться на (код|екран)|цей код|у цьому фрагменті|що робить (цей|ця) )/,
  /(na (mé |vaší |své )?obrazovce|sdílím obrazovku|tento kód|tenhle kód|podívejte se na (kód|obrazovku|toto)|v tomto (úryvku|fragmentu|kódu)|co dělá (tento|tahle|tato|tenhle) )/u
]

const LEAD_EN =
  /^(what|why|how|when|where|which|who|whom|whose|is|are|do|does|did|can|could|would|will|should|have|has|tell me|explain|describe|walk me through|give me|share|talk about|compare|define)\b/
const LEAD_RU =
  /^(что|чем|почему|зачем|как|когда|где|куда|откуда|какой|какая|какое|какие|каким|каких|кто|кого|сколько|расскажите|расскажи|объясните|объясни|опишите|опиши|приведите|приведи|поделитесь|сравните|можете|можешь|могли бы|есть ли|был ли|была ли|были ли|назовите|чего)(?!\p{L})/u
const LEAD_UK =
  /^(що|чим|чому|навіщо|як|коли|де|куди|звідки|який|яка|яке|які|яким|яких|хто|кого|скільки|розкажіть|розкажи|поясніть|поясни|опишіть|опиши|наведіть|наведи|поділіться|порівняйте|можете|можеш|чи|назвіть)(?!\p{L})/u
const LEAD_CS =
  /^(jak|proč|proc|co|kde|kdy|kam|odkud|který|která|které|kterým|kterou|kterého|kterých|ktery|ktera|ktere|kterym|ktereho|kterych|jaký|jaká|jaké|jakým|jakou|jakého|jakých|jaky|jaka|jake|jakym|jakeho|jakych|kolik|kdo|koho|komu|čím|čeho|čemu|cim|ceho|cemu|jestli|zda|můžete|můžeš|muzete|muzes|mohl byste|mohla byste|mohli byste|mohl bys|mohla bys|dokážete|dokazete|dokázal byste|dokazala byste|dokazal byste|dokázala byste|umíte|umite|uměl byste|uměla byste|řekněte|řekni|reknete|rekni|povězte|pověz|povezte|povez|vysvětlete|vysvětli|vysvetlete|vysvetli|popište|popiš|popiste|popis|uveďte|uveď|uvedte|uved|porovnejte|srovnejte|definujte|přibližte|priblizte|shrňte|shrnte|vyjmenujte|navrhněte|navrhnete|ukažte|ukazte|máte zkušenost|máte zkušenosti|máš zkušenost|máš zkušenosti|mate zkusenost|mate zkusenosti|mas zkusenost|mas zkusenosti|máte|máš|znáte|znáš|znate|znas|víte|víš|vite|vis|používáte|používáš|pouzivate|pouzivas|pracoval jste|pracovala jste|pracoval jsi|pracovala jsi)(?!\p{L})/u
const LEADS = [LEAD_EN, LEAD_RU, LEAD_UK, LEAD_CS]
const EMBEDDED_ASK =
  /\b(i('d| would) like to (know|hear)|i('m| am) curious|tell us)\b|(хотел(ось)? бы (узнать|услышать)|интересно,? (как|что|почему))|(хотів би (дізнатися|почути)|цікаво,? (як|що|чому))|(zajímá mě|zajímalo by mě|chtěl(?:a)? bych (?:vědět|slyšet|se zeptat)|rád(?:a)? bych (?:věděl(?:a)?|se zeptal(?:a)?))/u

const CODING_ORDER =
  /^(write|implement|refactor|debug|reverse|напишите|напиши|реализуйте|реализуй|напишіть|реалізуйте|реалізуй|napište|napiš|implementujte|implementuj|naimplementujte|naimplementuj|refaktorujte|odlaďte)(?!\p{L})/u
const LI_PARTICLE = /^\S+ ли(?!\p{L})/u
const CS_PAST_ASK =
  /^(?:pracoval|pracovala|pracovali|používal|používala|používali|pouzival|pouzivala|řešil|řešila|řešili|resil|resila|setkal|setkala|dělal|dělala|psal|psala|navrhoval|navrhovala|ladil|ladila|nasazoval|nasazovala|testoval|testovala|optimalizoval|optimalizovala|migroval|migrovala|vedl|vedla|měl|měla|byl|byla|zkoušel|zkoušela|zkousel|zkousela|zažil|zažila|zazil|zazila|implementoval|implementovala|konfiguroval|konfigurovala) (?:jste|jsi)(?!\p{L})/u
const CS_CLAUSE_ASK =
  /^(?:když|kdyz|pokud|jestliže|jestlize|představte si,? že|predstavte si,? ze|řekněme,? že|rekneme,? ze) [^,.!?]{1,120},\s*(?:tak )?(?:jak|proč|proc|co|jaký|jaká|jaké|jaky|jaka|jake|který|která|které|ktery|ktera|ktere|kde|kdy|kolik|můžete|muzete|mohl byste|mohla byste|popište|popiste|vysvětlete|vysvetlete|řekněte|reknete|udělal byste|udělala byste|udelal byste|řešil byste|řešila byste|resil byste|postupoval byste|postupovala byste|navrhl byste|navrhla byste)(?!\p{L})/u

export function normalize(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/^[–—•-]+\s*/u, '')
    .replace(/[«»‹›"“”„‚]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// The patterns below backtrack, so on a text of no natural length they would take quadratic time.
const MAX_JUDGED = 2000

/** The beginning of a phrase, with the question mark it ends with. */
function judged(raw: string): string {
  const t = normalize(raw)
  if (t.length <= MAX_JUDGED) return t
  return t.slice(0, MAX_JUDGED) + (t.endsWith('?') ? '?' : '')
}

// A greeting or thanks may come before a question or after it; what is left of the phrase then decides what it is.
const THANKS = String.raw`(?:спасибо(?: большое| огромное| вам| тебе| за (?:ответ|рассказ|пояснение|уточнение))*|благодарю(?: вас)?|дякую(?: вам| тобі| за (?:відповідь|розповідь))*|děkuj(?:i|u)(?: moc| vám| ti| za (?:odpověď|vysvětlení|čas|upřesnění))*|dekuj(?:i|u)(?: moc| vam| ti| za (?:odpoved|vysvetleni|cas))?|díky(?: moc| za (?:odpověď|vysvětlení))?|diky(?: moc| za (?:odpoved|vysvetleni))?|thank you(?: very much| so much)?(?: for (?:that|sharing|(?:the|your) answer))?|thanks(?: a lot| so much)?(?: for (?:that|sharing|(?:the|your) answer))?)`
const GREETING = String.raw`(?:здравствуйте|здравствуй|привет|приветствую|добрый (?:день|вечер)|доброе утро|доброго дня|приятно познакомиться|рад(?:а|ы)? знакомству|привіт|вітаю|добрий (?:день|вечір)|доброго (?:дня|ранку|вечора)|приємно познайомитися|dobrý (?:den|večer)|dobry (?:den|vecer)|dobré (?:ráno|odpoledne)|dobre (?:rano|odpoledne)|ahoj|čau|zdravím|zdravim|těší mě|tesi me|rád(?:a)? vás poznávám|hello|hi|hey|good (?:morning|afternoon|evening)|(?:it's |it is )?nice to meet you(?: too)?)`
const FILLER = String.raw`(?:да|ага|ну|так(?! как)|хорошо|отлично|(?:понятно|ясно|зрозуміло|rozumím)(?=[.!]|,? (?:спасибо|дякую|děkuj|díky))|окей|большое|огромное|всем|ещё раз|еще раз|коллеги|дуже|щиро|добре|гаразд|чудово|усім|колеги|ano|jo|no|dobře|jasně|skvěle|super|fajn|všem|kolegové|moc|ještě jednou|yes|yeah|ok|okay|great|good|well|so|alright|right|there|everyone|again)`
const COURTESY = new RegExp(String.raw`^(?:(?:${THANKS}|${GREETING}|${FILLER})(?!\p{L})[\s,.!;:—–-]*)+`, 'u')
const COURTESY_WORD = new RegExp(String.raw`(?<!\p{L})(?:${THANKS}|${GREETING})(?!\p{L})`, 'u')
const THANKS_WORD = new RegExp(String.raw`(?<!\p{L})${THANKS}(?!\p{L})`, 'u')
const COURTESY_TAIL = new RegExp(String.raw`[\s,.!]+(?:заранее |заздалегідь |předem )?${THANKS}(?=[\s.!?]*$)`, 'u')
const ADDRESS = /^\p{L}+(?: \p{L}+)?\s*[,.!]\s*/u

const SOCIAL = [
  ...HOW_ARE_YOU,
  /\b(hear|see) (me|us|my)\b|\b(you|we) ready\b|when(ever)? you(’re|'re| are) ready|\b(shall|can|could|should) we (start|begin|move on|go on)\b|\bgood time\b|give me (a|one) (sec|second|minute|moment)|share (your|the) screen|how(’s|'s| is) (it going|everything|your day|life)|how have you been|how are things|how do you do\W*$|how was your (day|week|weekend|trip|flight)|what(’s|'s| is) up\b|\bhave a (nice|good|great|lovely)|everything (ok|okay|fine|good|alright)\W*$|^(what an?|how (nice|lovely|great|good|interesting|wonderful)) /,
  /слыш(но|ите|ишь)(?!\p{L})|(меня|нас|экран) вид(но|ите|ишь)|вид(но|ите|ишь) (меня|нас|(мой |наш )?экран)|готов(ы|а)?( ли( вы| ты)?)?( (начать|начинать|приступить|к (интервью|собеседованию|разговору)))?[\s.?!]*$|удобно( ли)?( вам)?( сейчас)? (говорить|общаться|разговаривать)|можете( сейчас)? говорить|можем (начинать|начать|приступать)|как( у (вас|тебя))?( ваши)? (дела|жизнь|настроение|самочувствие)(?!\p{L}| со? )|как (прошли|прошёл|прошел) (выходные|день|отпуск)|(добрались|доехали)[\s.?!]*$|что нового[\s.?!]*$|вс[её] (в порядке|хорошо|нормально)[\s.?!]*$|обращаться|чем (могу|можем) помочь|^как (раз|всегда|обычно|скажете|договаривались|приятно|хорошо)(?!\p{L})|экраном/u,
  /(чути|чуєте|чуєш)(?!\p{L})|(мене|нас|екран) видно|(видно|бачите|бачиш) (мене|нас|(мій |наш )?екран)|готов(і|ий|а)( (почати|починати|до (інтерв['’ʼ]?ю|співбесіди|розмови)))?[\s.?!]*$|зручно( вам)?( зараз)? (говорити|спілкуватися|розмовляти)|можемо (починати|почати)|як( у (вас|тебе))?( ваші)? (справи|життя|настрій)(?!\p{L}| (з|із|зі) )|як (минули|пройшли|минув|пройшов) (вихідні|день|відпустка)|(дісталися|дістались|доїхали)[\s.?!]*$|що нового[\s.?!]*$|все (гаразд|добре|в порядку)[\s.?!]*$|звертатися|^як (раз|завжди|зазвичай|скажете|домовлялися|приємно|добре)(?!\p{L})|екраном/u,
  /(slyšíte|slyšíme|slyšíš|slysite|slysime)(?!\p{L})|(je mě|je nás|obrazovku) vidět|(vidíte|vidíš) (?:(?:teď|ted) )?(mě|nás|((moji|mou|naši) )?obrazovku)|jste připraven[ia]?[\s.?!]*$|můžeme (?:pomalu )?(začít|pokračovat)|muzeme (?:pomalu )?(zacit|pokracovat)|máte teď čas|je teď vhodná chvíle|jak (se máte|se máš|se mate|se mas|to jde|proběhl víkend|jste dorazil|jste dorazila)|co je nového[\s.?!]*$|všechno (v pořádku|fajn|ok|dobré)[\s.?!]*$|jak vám mám říkat|jak se vám daří|s čím (vám )?(můžu|můžeme) pomoci/u
]

const ORDER =
  /^(tell (me|us)|explain|describe|walk (me|us) through|give (me|us) an example|share|talk about|compare|define|расскажите|расскажи|объясните|объясни|опишите|опиши|приведите|приведи|поделитесь|сравните|назовите|розкажіть|розкажи|поясніть|поясни|опишіть|опиши|наведіть|наведи|поділіться|порівняйте|назвіть|řekněte|řekni|reknete|rekni|povězte|pověz|povezte|povez|vysvětlete|vysvětli|vysvetlete|vysvetli|popište|popiš|popiste|popis|uveďte|uveď|uvedte|uved|porovnejte|srovnejte|definujte|přibližte|priblizte|shrňte|shrnte|vyjmenujte|navrhněte|navrhnete|ukažte|ukazte)(?!\p{L})/u
const ASKS_ALONE =
  /^(why|how|what|which|who|почему|зачем|как|чем|сколько|чому|навіщо|як|чим|скільки|что такое|що таке|proč|proc|jak|co je|co to je|co znamená|co znamena|jaký je rozdíl|jaky je rozdil|jak funguje|máte zkušenost|máte zkušenosti|máš zkušenost|máš zkušenosti|mate zkusenost|mate zkusenosti|mas zkusenost|mas zkusenosti|kolik|čím|cim|který|která|které|ktery|ktera|ktere|jaký (?:je|máte|používáte)|jaká je|jaké (?:jsou|máte|používáte)|zda|jestli|(can|could|would|will|do|did|have|are) you|(можете|могли бы вы?|можешь) (рассказать|объяснить|описать|привести|назвать|пояснить|сравнить)|(можете|могли б ви?|можеш) (розповісти|пояснити|описати|навести|назвати|порівняти)|(můžete|muzete|mohl byste|mohla byste|mohli byste|můžeš|muzes|mohl bys|mohla bys) (?:mi |nám |nam )?(?:prosím |prosim )?(?:říct|říci|rict|vysvětlit|vysvetlit|popsat|uvést|uvest|porovnat|srovnat|přiblížit|priblizit|shrnout|rozvést|rozvest)|есть ли|чи)(?!\p{L})/u

const ORDER_NEXT = `(?=${ORDER.source.slice(1)})`
const CALLED = String.raw`(?:, ?\p{L}+(?: \p{L}+)?)??`
const PLEASANTRY = new RegExp(
  '^(?:' +
    String.raw`(?:ну |а |and |so |no |tak )?(?:${HOW_ARE_YOU_FORMS.join('|')})${CALLED}(?:\s*[.?!]+\s*|\s*,\s*${ORDER_NEXT}|(?<=you)\s+${ORDER_NEXT})` +
    '|' +
    String.raw`(?:ну |а |and |so |no |tak )?(?:` +
    [
      String.raw`как (?:(?:ваш[аеи]|тво[иёея]|у вас|у тебя) )?(?:дела|жизнь|настроение|самочувствие)(?: у (?:вас|тебя))?(?: сегодня| сейчас)?`,
      String.raw`как (?:вы )?(?:поживаете|добрались|доехали)`,
      String.raw`як (?:(?:ваш[іе]?|тво[єї]|у вас|у тебе) )?(?:справи|життя|настрій|самопочуття)(?: у (?:вас|тебе))?(?: сьогодні| зараз)?`,
      String.raw`як (?:ви )?(?:поживаєте|дісталися|дісталис[ья]|доїхали)|як ся маєте`,
      String.raw`jak se(?: vám| ti)?(?: dnes| teď)? (?:vede|daří)`,
      String.raw`how(?:['’]s| is) (?:it going|everything|your day(?: going)?)(?: today)?|how are things(?: going)?|how do you do|how have you been`
    ].join('|') +
    String.raw`)(?:\s*[.?!,;:—–-]+\s*|\s+${ORDER_NEXT})` +
    ')',
  'u'
)
const SMALLER_TALK =
  /(?<!\p{L})(погода(?!\p{L})|семь[яюи]|сім['’ʼ]?[яїю]|устал|втомил|отдохнул|відпочил|выспал|виспал|дорог[аеу](?!\p{L})|ча[йюя](?!\p{L})|кофе|кави(?!\p{L})|počasí|rodin[auy]|unaven|vyspal|cesta|káv[auy]|čaj(?!\p{L}))|\b(the weather|your family|tired|jet ?lag|find us|coffee|tea)\b/u
const MAX_SENTENCES = 4

/** The question behind a greeting that is itself one. */
function askBehindPleasantry(t: string): string | null {
  let s = t
  let greeted = false
  for (let more = true; more; ) {
    const next = s.replace(COURTESY, '').replace(PLEASANTRY, () => ((greeted = true), ''))
    more = next !== s
    s = next
    // «Здравствуйте, Иван, как дела?»
    if (!more && !greeted && ADDRESS.test(s)) {
      s = s.replace(ADDRESS, '')
      more = PLEASANTRY.test(s)
    }
  }
  if (!greeted) return null
  const sentences = s.replace(COURTESY_TAIL, '').split(/(?<=[.!?])\s+/)
  for (let i = 0; i < Math.min(sentences.length, MAX_SENTENCES); i++) {
    const rest = sentences.slice(i).join(' ')
    for (const s of ADDRESS.test(rest) ? [rest, rest.replace(ADDRESS, '')] : [rest]) {
      if ([...SOCIAL, SMALLER_TALK].some((r) => r.test(s))) continue
      const n = words(s)
      const last = i === sentences.length - 1
      if (ORDER.test(s) || CODING_ORDER.test(s) || SCREEN.some((r) => r.test(s))) return s
      if (n >= 2 && FOLLOW_UP.some((r) => r.test(s))) return s
      if (n >= 3 && (ASKS_ALONE.test(s) || LI_PARTICLE.test(s) || CS_PAST_ASK.test(s) || CS_CLAUSE_ASK.test(s) || EMBEDDED_ASK.test(s))) return s
      if (last && /\?\s*$/.test(s) && n >= (LEADS.some((r) => r.test(s)) ? 3 : 4)) return s
    }
  }
  return null
}

/** The question of a phrase that opens or ends with a courtesy; null when there is nothing but courtesy in it. */
function askBesideCourtesy(t: string): string | null {
  return askBesidePlainCourtesy(t) ?? askBehindPleasantry(t)
}

function askBesidePlainCourtesy(t: string): string | null {
  const lead = COURTESY.exec(t)?.[0] ?? ''
  const opens = COURTESY_WORD.test(lead)
  const whole = opens ? t.slice(lead.length) : t
  const rest = whole.replace(COURTESY_TAIL, '')
  if (!opens && rest === whole) return null
  const thanks = THANKS_WORD.test(lead)
  const endsQ = /\?\s*$/.test(t)
  const asks = (phrase: string, addressed = false): string | null => {
    const s = phrase.replace(
      /^(?:(?:а|и|ну|но|і|та|але|теперь|тогда|тепер|a|ale|tak|takže|teď|and|so|but|then|now) )+(?=\p{L})(?!если |якщо |(?:как|что|як|що) (?:насч[её]т|же|тогда|если|якщо|щодо))/u,
      ''
    )
    const n = words(s)
    if (SOCIAL.some((r) => r.test(s))) return null
    const question =
      (endsQ && (n >= 3 || LEADS.some((r) => r.test(s)))) ||
      ORDER.test(s) ||
      CODING_ORDER.test(s) ||
      (n >= 2 && FOLLOW_UP.some((r) => r.test(s))) ||
      (n >= 3 && (ASKS_ALONE.test(s) || (!thanks && !addressed && /^(что (вы|ты)|що (ви|ти))(?!\p{L})/u.test(s)))) ||
      (n >= 3 && (LI_PARTICLE.test(s) || CS_PAST_ASK.test(s) || CS_CLAUSE_ASK.test(s) || EMBEDDED_ASK.test(s))) ||
      SCREEN.some((r) => r.test(s))
    return question ? s : null
  }
  const direct = asks(rest)
  if (direct || !ADDRESS.test(rest)) return direct
  // «Спасибо, понял, как это работает» is no question, unlike «Здравствуйте, Иван, как это работает».
  const addressed = rest.replace(ADDRESS, '')
  return endsQ || !thanks || ORDER.test(addressed) ? asks(addressed, true) : null
}

/** What a phrase is judged by: without its opener, and without a greeting that a question stands beside. */
function essence(t: string): string {
  return askBesideCourtesy(t) ?? stripOpener(t)
}

function words(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

function stripOpener(t: string): string {
  return t.replace(/^(ok(ay)?|so|well|alright|хорошо|ладно|итак|так|окей|добре|гаразд|отже|fajn|takže|teď|no|jasně|super|skvěle)[, ]+/, '')
}

function trailingAsk(t: string): { kind: UtteranceKind; text: string } | null {
  const parts = t.split(/(?<=[.!])\s+/).filter(Boolean)
  if (parts.length < 2) return null
  const last = stripOpener(parts[parts.length - 1]).trim()
  const n = words(last)
  if (n < 3) return null
  if (SMALL_TALK.some((r) => r.test(last)) || SOCIAL.some((r) => r.test(last))) return null
  if (CODING_ORDER.test(last)) return { kind: 'coding_task', text: last }
  if (SCREEN.some((r) => r.test(last))) return { kind: 'screen_reference', text: last }
  if (ORDER.test(last) || ASKS_ALONE.test(last) || CS_PAST_ASK.test(last) || CS_CLAUSE_ASK.test(last)) {
    return { kind: 'question', text: last }
  }
  if (n >= 4 && (LEADS.some((r) => r.test(last)) || LI_PARTICLE.test(last) || EMBEDDED_ASK.test(last))) {
    return { kind: 'question', text: last }
  }
  if (/\?\s*$/.test(last) && n >= 3) return { kind: 'question', text: last }
  return null
}

export function startsQuestion(raw: string): boolean {
  const { kind, confidence } = classify(raw)
  if (confidence !== 'high' || (kind !== 'question' && kind !== 'coding_task')) return false
  const j = judged(raw)
  const s = essence(j)
  if ([...LEADS, LI_PARTICLE, CS_PAST_ASK, CS_CLAUSE_ASK, EMBEDDED_ASK, CODING_ORDER].some((r) => r.test(s))) return true
  return trailingAsk(j) !== null
}

export function classify(raw: string): Classification {
  const t = judged(raw)
  const n = words(t)
  if (n === 0) return { kind: 'unknown', confidence: 'low' }
  const endsQ = /\?\s*$/.test(t)
  const asked = askBesideCourtesy(t)
  const stripped = asked ?? stripOpener(t)
  if (!asked && n <= 8 && SMALL_TALK.some((r) => r.test(stripped))) return { kind: 'small_talk', confidence: 'high' }
  if (FOLLOW_UP.some((r) => r.test(stripped))) return { kind: 'follow_up', confidence: endsQ || n >= 2 ? 'high' : 'low' }
  if (SCREEN.some((r) => r.test(stripped))) return { kind: 'screen_reference', confidence: 'high' }
  if (CODING.some((r) => r.test(stripped))) return { kind: 'coding_task', confidence: 'high' }

  const lead = LEADS.some((r) => r.test(stripped))
  const liParticle = LI_PARTICLE.test(stripped)
  const csPastAsk = CS_PAST_ASK.test(stripped)
  const csClauseAsk = CS_CLAUSE_ASK.test(stripped)
  if (endsQ && n >= 3) return { kind: 'question', confidence: 'high' }
  if ((csPastAsk || csClauseAsk) && n >= 3) return { kind: 'question', confidence: 'high' }
  if ((lead || liParticle) && n >= 4) return { kind: 'question', confidence: 'high' }
  if (EMBEDDED_ASK.test(stripped) && n >= 5) return { kind: 'question', confidence: 'high' }
  const tail = trailingAsk(t)
  if (tail) return { kind: tail.kind, confidence: 'high' }
  if (endsQ || lead || liParticle || csPastAsk || csClauseAsk) return { kind: 'question', confidence: 'low' }
  if (n < 3) return { kind: 'unknown', confidence: 'low' }
  return { kind: 'statement', confidence: 'high' }
}

export function isExpandRequest(raw: string): boolean {
  const t = normalize(raw)
  return /\b(repeat|say (it|that) again|more detail|elaborate|expand)\b|(повтори|раскрой|подробнее|разверни)|(повтори|розкрий|детальніше|розгорни)|(zopakuj|zopakujte|řekněte znovu|podrobněji|rozveď|rozveďte|víc detailů|více detailů)/u.test(
    t
  )
}

/** Character-trigram Dice coefficient: robust to ASR word-boundary noise and morphology. */
export function similarity(a: string, b: string): number {
  const ga = trigrams(normalize(a))
  const gb = trigrams(normalize(b))
  if (!ga.size || !gb.size) return 0
  let inter = 0
  for (const [g, c] of ga) inter += Math.min(c, gb.get(g) ?? 0)
  let total = 0
  for (const c of ga.values()) total += c
  for (const c of gb.values()) total += c
  return (2 * inter) / total
}

function trigrams(s: string): Map<string, number> {
  const clean = ` ${s.replace(/[^\p{L}\p{N} ]/gu, '')} `
  const m = new Map<string, number>()
  for (let i = 0; i + 3 <= clean.length; i++) {
    const g = clean.slice(i, i + 3)
    m.set(g, (m.get(g) ?? 0) + 1)
  }
  return m
}
