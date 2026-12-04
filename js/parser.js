/* Kharcha parser — turns a spoken or typed sentence into expense entries.
   Pure rule-based: no network, no AI. Works in the browser (window.KharchaParser)
   and in Node (module.exports) so it can be unit-tested. */
(function (root) {
  'use strict';

  const DEFAULT_CATS = [
    { name: 'Food', color: '#E4572E' },
    { name: 'Groceries', color: '#2A9D8F' },
    { name: 'Transport', color: '#2F3BA8' },
    { name: 'Bills', color: '#8E5CC8' },
    { name: 'Shopping', color: '#E09A0B' },
    { name: 'Rent', color: '#5F646C' },
    { name: 'Health', color: '#C2417A' },
    { name: 'Fun', color: '#5C8A2E' },
    { name: 'Travel', color: '#1F9AA8' },
    { name: 'Personal', color: '#B07D48' },
    { name: 'Education', color: '#4F6D7A' },
    { name: 'Other', color: '#9AA0A6' }
  ];
  const DEFAULT_PAYS = ['UPI', 'Card', 'Cash'];

  // Category dictionary. Multi-word phrases win over single words (longest match).
  const DICT = {
    Food: ['swiggy', 'zomato', 'restaurant', 'restaurants', 'lunch', 'dinner', 'breakfast', 'brunch', 'snack', 'snacks', 'chai', 'tea', 'coffee', 'starbucks', 'ccd', 'cafe coffee day', 'cafe', 'canteen', 'mess', 'tiffin', 'food', 'pizza', 'burger', 'burgers', 'biryani', 'dosa', 'idli', 'vada', 'vada pav', 'samosa', 'samosas', 'momos', 'maggi', 'juice', 'lassi', 'icecream', 'ice cream', 'dessert', 'cake', 'pastry', 'sweets', 'mithai', 'bakery', 'dominos', "domino's", 'kfc', 'mcdonalds', "mcdonald's", 'mcd', 'subway', 'burger king', 'haldiram', 'haldirams', 'chaayos', 'eatsure', 'chaat', 'pani puri', 'paani puri', 'bhel', 'thali', 'meal', 'meals', 'dhaba', 'barbeque', 'barbeque nation', 'bbq', 'shawarma', 'noodles', 'sandwich', 'paratha', 'poha', 'misal', 'misal pav', 'pav bhaji', 'frankie', 'rolls', 'kebab', 'tandoori', 'dineout', 'zomato gold'],
    Groceries: ['grocery', 'groceries', 'vegetables', 'vegetable', 'veggies', 'sabzi', 'sabji', 'fruits', 'fruit', 'milk', 'curd', 'dahi', 'paneer', 'eggs', 'egg', 'bread', 'butter', 'atta', 'rice', 'dal', 'oil', 'sugar', 'salt', 'kirana', 'general store', 'dmart', 'd mart', 'bigbasket', 'big basket', 'blinkit', 'zepto', 'instamart', 'swiggy instamart', 'jiomart', 'jio mart', 'reliance fresh', 'star bazaar', 'spencers', 'natures basket', 'supermarket', 'provisions', 'ration', 'onion', 'onions', 'tomato', 'tomatoes', 'potato', 'potatoes', 'banana', 'bananas', 'apple', 'apples', 'mango', 'mangoes', 'ghee', 'masala', 'spices', 'flour', 'biscuits'],
    Transport: ['uber', 'ola', 'rapido', 'auto', 'rickshaw', 'auto rickshaw', 'cab', 'taxi', 'metro', 'bus', 'local train', 'petrol', 'diesel', 'fuel', 'cng', 'petrol pump', 'parking', 'toll', 'fastag', 'fast tag', 'bike service', 'car service', 'car wash', 'puncture', 'namma yatri', 'bluesmart', 'blu smart', 'bike taxi', 'ride'],
    Bills: ['electricity', 'electricity bill', 'light bill', 'msedcl', 'mseb', 'water bill', 'gas bill', 'gas cylinder', 'cylinder', 'indane', 'bharat gas', 'hp gas', 'recharge', 'mobile recharge', 'phone bill', 'jio', 'airtel', 'vi', 'vodafone', 'bsnl', 'wifi', 'broadband', 'internet', 'fibernet', 'act fibernet', 'dth', 'tata play', 'tataplay', 'dish tv', 'netflix', 'amazon prime', 'prime video', 'hotstar', 'disney hotstar', 'jiocinema', 'jio cinema', 'spotify', 'youtube premium', 'subscription', 'emi', 'insurance', 'credit card bill', 'card bill', 'bill', 'bills', 'lic', 'postpaid', 'prepaid', 'icloud', 'google one', 'chatgpt', 'claude'],
    Shopping: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'tata cliq', 'decathlon', 'ikea', 'clothes', 'clothing', 'shirt', 'shirts', 'tshirt', 't shirt', 't-shirt', 'jeans', 'trousers', 'shoes', 'shoe', 'sandals', 'slippers', 'kurta', 'saree', 'dress', 'watch', 'headphones', 'earphones', 'earbuds', 'charger', 'gadget', 'gift', 'gifts', 'croma', 'reliance digital', 'lenskart', 'mall', 'shopping', 'cosmetics', 'perfume', 'bag', 'wallet', 'zara', 'h&m', 'uniqlo', 'westside', 'pantaloons', 'max fashion', 'trends', 'bedsheet', 'furniture', 'utensils', 'appliance'],
    Rent: ['rent', 'house rent', 'room rent', 'pg', 'maintenance', 'society maintenance', 'society', 'deposit', 'brokerage', 'flat rent'],
    Health: ['medicine', 'medicines', 'medical', 'pharmacy', 'chemist', 'doctor', 'clinic', 'hospital', 'lab test', 'blood test', 'pharmeasy', '1mg', 'netmeds', 'apollo', 'dentist', 'dental', 'gym', 'gym fees', 'cult', 'cultfit', 'cult fit', 'physio', 'physiotherapy', 'consultation', 'tablets', 'health checkup', 'vitamins', 'protein'],
    Fun: ['movie', 'movies', 'cinema', 'pvr', 'inox', 'bookmyshow', 'book my show', 'concert', 'party', 'drinks', 'beer', 'alcohol', 'liquor', 'wine', 'bar', 'pub', 'club', 'game', 'games', 'gaming', 'playstation', 'steam', 'outing', 'bowling', 'go karting', 'karting', 'turf', 'cricket', 'match tickets', 'event', 'standup', 'stand up', 'comedy show'],
    Travel: ['flight', 'flights', 'indigo', 'air india', 'vistara', 'akasa', 'spicejet', 'irctc', 'train ticket', 'bus ticket', 'redbus', 'red bus', 'makemytrip', 'make my trip', 'goibibo', 'hotel', 'hotels', 'oyo', 'airbnb', 'trip', 'vacation', 'holiday', 'tour', 'travel', 'visa', 'luggage', 'resort', 'homestay', 'train'],
    Personal: ['haircut', 'hair cut', 'salon', 'barber', 'spa', 'parlour', 'parlor', 'grooming', 'laundry', 'dry clean', 'dry cleaning', 'ironing', 'istri', 'press', 'shaving', 'facial', 'massage'],
    Education: ['book', 'books', 'course', 'courses', 'udemy', 'coursera', 'tuition', 'fees', 'school fees', 'college fees', 'stationery', 'exam fee', 'exam', 'certification', 'kindle', 'leetcode']
  };

  const BRANDS = {
    dmart: 'DMart', 'd mart': 'DMart', kfc: 'KFC', pvr: 'PVR', inox: 'INOX', irctc: 'IRCTC', lic: 'LIC',
    ccd: 'CCD', mcd: "McDonald's", mcdonalds: "McDonald's", bigbasket: 'BigBasket', jiomart: 'JioMart',
    bookmyshow: 'BookMyShow', makemytrip: 'MakeMyTrip', oyo: 'OYO', msedcl: 'MSEDCL', mseb: 'MSEB',
    upi: 'UPI', emi: 'EMI', dth: 'DTH', bsnl: 'BSNL', 'h&m': 'H&M', '1mg': '1mg', icloud: 'iCloud',
    chatgpt: 'ChatGPT', youtube: 'YouTube', cng: 'CNG', pg: 'PG', bbq: 'BBQ'
  };

  const FILLERS = new Set(('spent spend spending paid pay paying gave give given bought buy purchased got for on at to of the a an ' +
    'i ive i\'ve my me we was is it some worth total rs rupees rupee inr bucks via using through with by in from just only approx ' +
    'around about cost costs costing charged charge expense expenses kharcha kiya ka ke ki liye mein pe par have had has been ' +
    'like um umm uh okay ok so today yesterday paise').split(' '));
  const QTY_UNITS = /^(kg|kgs|kilo|kilos|g|gm|gms|gram|grams|l|ltr|ltrs|litre|litres|liter|liters|ml|pcs|pc|pieces|piece|dozen|packets|packet|plates|plate|x|nos|units|items|people|persons|person|km|kms|hours|hour|hrs|min|mins|minutes|bottles|bottle|cups|cup|boxes|box|tickets?)\b/;

  const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const SCALES = { hundred: 100, thousand: 1000, k: 1000, lakh: 100000, lakhs: 100000, lac: 100000, lacs: 100000 };
  const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MONTH_RE = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)';

  // ---------- helpers ----------
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const squash = (s) => s.replace(/\s+/g, ' ').trim();

  // Build the phrase list once: [{phrase, cat, re}] sorted longest first.
  let PHRASES = null;
  const WORDS = new Map(); // single word -> cat (for fuzzy matching)
  function phrases() {
    if (PHRASES) return PHRASES;
    PHRASES = [];
    for (const [cat, list] of Object.entries(DICT)) {
      for (const p of list) {
        PHRASES.push({ phrase: p, cat, re: new RegExp('(^|[^a-z0-9])' + esc(p) + '(?=$|[^a-z0-9])') });
        if (!p.includes(' ')) WORDS.set(p, cat);
      }
    }
    PHRASES.sort((a, b) => b.phrase.length - a.phrase.length);
    return PHRASES;
  }

  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const prev = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      let diag = prev[0]; prev[0] = i; let rowMin = prev[0];
      for (let j = 1; j <= b.length; j++) {
        const tmp = prev[j];
        prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
        diag = tmp; rowMin = Math.min(rowMin, prev[j]);
      }
      if (rowMin > max) return max + 1;
    }
    return prev[b.length];
  }

  // "two hundred fifty" -> "250", "fifteen hundred" -> "1500", "two fifty" -> "250"
  function wordsToDigits(text) {
    const toks = text.split(/(\s+)/);
    const out = [];
    let i = 0;
    const isNumWord = (w) => w in ONES || w in TENS || w === 'hundred' || w === 'thousand' || w === 'lakh' || w === 'lakhs' || w === 'lac';
    while (i < toks.length) {
      const w = toks[i];
      if (!isNumWord(w) || w === 'hundred' || w === 'thousand' || w.startsWith('la')) { out.push(w); i++; continue; }
      // collect a run of number words (skipping whitespace and "and")
      const run = []; let j = i;
      while (j < toks.length) {
        const t = toks[j];
        if (/^\s+$/.test(t)) { j++; continue; }
        if (isNumWord(t) || (t === 'and' && run.length && j + 2 < toks.length && isNumWord(toks[j + 2]))) { run.push(t); j++; continue; }
        break;
      }
      // trim trailing whitespace tokens we may have consumed
      while (j > i && /^\s+$/.test(toks[j - 1])) j--;
      const words = run.filter((x) => x !== 'and');
      // "two fifty" style: single digit followed by a tens word with nothing else
      let total = 0, current = 0;
      if (words.length === 2 && words[0] in ONES && ONES[words[0]] < 10 && (words[1] in TENS || (words[1] in ONES && ONES[words[1]] >= 10))) {
        total = ONES[words[0]] * 100 + (TENS[words[1]] || ONES[words[1]]);
      } else {
        for (const x of words) {
          if (x in ONES) current += ONES[x];
          else if (x in TENS) current += TENS[x];
          else if (x === 'hundred') current = (current || 1) * 100;
          else if (x === 'thousand') { total += (current || 1) * 1000; current = 0; }
          else { total += (current || 1) * 100000; current = 0; }
        }
        total += current;
      }
      out.push(String(total));
      i = j;
    }
    return out.join('');
  }

  function normalize(text) {
    let t = ' ' + String(text || '').toLowerCase() + ' ';
    t = t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
    t = t.replace(/₹/g, ' ₹ ');
    t = t.replace(/(\d),(?=\d{2,3}\b)/g, '$1').replace(/(\d),(?=\d)/g, '$1');
    t = t.replace(/\/-/g, ' ');
    t = t.replace(/\brs\.?(?=\s|\d)/g, ' rs ');
    t = t.replace(/(\d)(rs|inr|rupees?|bucks)\b/g, '$1 $2');
    t = wordsToDigits(t);
    return squash(t);
  }

  // ---------- dates ----------
  function findDate(text, today) {
    let m;
    const rules = [
      [/\b(day before yesterday|parso)\b/, () => addDays(today, -2)],
      [/\b(yesterday|yday|kal)\b/, () => addDays(today, -1)],
      [/\b(today|aaj|tonight|this morning|this evening|this afternoon)\b/, () => addDays(today, 0)],
      [/\b(\d{1,2}) days? ago\b/, (mm) => addDays(today, -Number(mm[1]))],
      [/\ba day ago\b/, () => addDays(today, -1)],
      [/\b(?:last week)\b/, () => addDays(today, -7)]
    ];
    for (const [re, fn] of rules) {
      if ((m = text.match(re))) return { date: fn(m), at: m.index, text: text.replace(m[0], ' ') };
    }
    // weekdays: "last monday", "on monday", "monday"
    m = text.match(/\b(last|on|this past|previous)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday|tues|thurs)\b/);
    if (m) {
      const name = m[2] === 'tues' ? 'tuesday' : m[2] === 'thurs' ? 'thursday' : m[2];
      const target = WEEKDAYS.indexOf(name);
      let diff = (today.getDay() - target + 7) % 7;
      if (diff === 0 && m[1] === 'last') diff = 7;
      return { date: addDays(today, -diff), at: m.index, text: text.replace(m[0], ' ') };
    }
    // "2nd december", "on 2 dec", "december 2nd"
    m = text.match(new RegExp('\\b(?:on\\s+(?:the\\s+)?)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MONTH_RE + '\\b'));
    let m2 = text.match(new RegExp('\\b(?:on\\s+)?' + MONTH_RE + '\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b'));
    if (m || m2) {
      const day = Number(m ? m[1] : m2[2]);
      const mon = MONTHS.indexOf((m ? m[2] : m2[1]).slice(0, 3));
      if (day >= 1 && day <= 31 && mon >= 0) {
        let d = new Date(today.getFullYear(), mon, day);
        if (d > today) d = new Date(today.getFullYear() - 1, mon, day);
        return { date: d, at: (m || m2).index, text: text.replace((m || m2)[0], ' ') };
      }
    }
    // "on 2nd", "on the 15th" (ordinal required so amounts are never read as dates)
    m = text.match(/\b(?:on\s+(?:the\s+)?)?(\d{1,2})(st|nd|rd|th)\b/);
    if (m) {
      const day = Number(m[1]);
      if (day >= 1 && day <= 31) {
        let d = new Date(today.getFullYear(), today.getMonth(), day);
        if (d > today) d = new Date(today.getFullYear(), today.getMonth() - 1, day);
        return { date: d, at: m.index, text: text.replace(m[0], ' ') };
      }
    }
    return { date: null, at: -1, text };
  }

  // ---------- payment ----------
  function findPay(text, pays) {
    const list = pays && pays.length ? pays : DEFAULT_PAYS;
    const lower = list.map((p) => p.toLowerCase());
    const pick = (want) => { const i = lower.findIndex((p) => p === want || p.includes(want)); return i >= 0 ? list[i] : null; };
    const connector = '(?:(?:paid|pay|via|using|through|by|with|in|on|from|thru)\\s+)*';
    const notBill = '(?!\\s+(?:bill|payment|emi|due))';
    // 1. user's own payment names, e.g. "HDFC card", "ICICI", "Amazon Pay"
    const candidates = [];
    list.forEach((p, i) => {
      const lp = lower[i];
      candidates.push([lp, p]);
      for (const tok of lp.split(/\s+/)) {
        if (tok.length >= 3 && !['card', 'credit', 'debit', 'bank', 'account', 'wallet', 'upi', 'cash', 'pay'].includes(tok)) candidates.push([tok, p]);
      }
    });
    candidates.sort((a, b) => b[0].length - a[0].length);
    for (const [word, pay] of candidates) {
      if (['upi', 'cash', 'card'].includes(word)) continue; // handled below with synonyms
      const re = new RegExp('\\b' + connector + esc(word) + '(?:\\s+card)?\\b' + notBill);
      const m = text.match(re);
      if (m) return { pay, text: text.replace(m[0], ' ') };
    }
    const generic = [
      [/(?:upi|gpay|g pay|google pay|phonepe|phone pe|paytm|bhim|amazon pay|cred|qr|scanned|scan)/, 'upi'],
      [/(?:cash|nakad|nakit)/, 'cash'],
      [/(?:credit card|debit card|card|swiped|swipe)/, 'card']
    ];
    for (const [re, key] of generic) {
      const m = text.match(new RegExp('\\b' + connector + re.source + '\\b' + notBill));
      if (m) {
        const pay = pick(key) || (key === 'upi' ? 'UPI' : key === 'cash' ? 'Cash' : 'Card');
        return { pay, text: text.replace(m[0], ' ') };
      }
    }
    return { pay: null, text };
  }

  // ---------- tags ----------
  function findTags(text) {
    const tags = [];
    text = text.replace(/#([a-z0-9_]+)/g, (_, t) => { tags.push(t); return ' '; });
    text = text.replace(/\b(?:hashtag|hash tag|tag|tagged)\s+([a-z0-9_]+)/g, (_, t) => { tags.push(t); return ' '; });
    return { tags, text };
  }

  // ---------- amounts ----------
  const AMT_RE = /(₹\s*|\brs\s+|\binr\s+)?(\d+(?:\.\d+)?)(?:\s*(k|thousand|lakhs?|lacs?|hundred))?(?![a-z0-9.])(\s*(?:rs|rupees?|inr|bucks|₹))?/g;
  function findAmounts(text) {
    const out = [];
    let m;
    AMT_RE.lastIndex = 0;
    while ((m = AMT_RE.exec(text))) {
      const after = text.slice(m.index + m[0].length).trim();
      const marked = !!(m[1] || m[4]);
      if (!marked && !m[3] && QTY_UNITS.test(after)) continue; // "2 kg", "3 plates"
      // "2 coffees", "3 samosas": a small count before a plural noun is a quantity, not money
      if (!marked && !m[3] && /^\d$/.test(m[2]) && /^[a-z]{3,}s\b/.test(after) && /\d{2,}/.test(text.replace(m[0], ' '))) continue;
      let v = parseFloat(m[2]);
      const unit = m[3] || '';
      if (unit === 'k' || unit === 'thousand') v *= 1000;
      else if (unit.startsWith('la')) v *= 100000;
      else if (unit === 'hundred') v *= 100;
      if (!(v > 0)) continue;
      out.push({ value: Math.round(v * 100) / 100, start: m.index, end: m.index + m[0].length, marked });
    }
    // If any amount carries a currency marker, ignore unmarked numbers next to it (e.g. "2 coffees ₹180")
    if (out.length > 1 && out.some((a) => a.marked) && out.some((a) => !a.marked)) {
      const marked = out.filter((a) => a.marked);
      if (marked.length === 1) return marked;
    }
    return out;
  }

  // ---------- naming and categories ----------
  function cleanName(text) {
    const words = squash(text.replace(/[^a-z0-9&'\- ]/g, ' ')).split(' ').filter((w) => w && !FILLERS.has(w));
    while (words.length && words[0] === 'and') words.shift();
    while (words.length && words[words.length - 1] === 'and') words.pop();
    return words.join(' ');
  }

  function displayName(name) {
    if (!name) return '';
    let s = ' ' + name + ' ';
    for (const [k, v] of Object.entries(BRANDS)) s = s.replace(new RegExp('(^|\\s)' + esc(k) + '(?=\\s)', 'g'), '$1' + v);
    s = s.trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function categorize(name, cats, learned) {
    const key = name.toLowerCase();
    const catNames = (cats || DEFAULT_CATS).map((c) => c.name);
    const ok = (c) => c && catNames.includes(c);
    learned = learned || {};
    if (ok(learned[key])) return { cat: learned[key], confident: true };
    const words = key.split(' ').filter(Boolean);
    for (const w of words) if (ok(learned['w:' + w])) return { cat: learned['w:' + w], confident: true };
    // user's own category names, e.g. "Pets", "Kids"
    for (const c of catNames) {
      const lc = c.toLowerCase();
      if (lc !== 'other' && new RegExp('(^|\\s)' + esc(lc) + '(\\s|$)').test(key)) return { cat: c, confident: true };
    }
    for (const p of phrases()) {
      if (p.re.test(key) && ok(p.cat)) return { cat: p.cat, confident: true };
    }
    // fuzzy: "swigy", "zomoto", "petro", "grocries"
    for (const w of words) {
      if (w.length < 4) continue;
      const max = w.length >= 7 ? 2 : 1;
      let best = null, bestD = max + 1;
      for (const [dw, cat] of WORDS) {
        if (dw.length < 4) continue;
        const d = editDistance(w, dw, max);
        if (d < bestD) { bestD = d; best = cat; }
      }
      if (best && ok(best)) return { cat: best, confident: true };
    }
    return { cat: catNames.includes('Other') ? 'Other' : catNames[catNames.length - 1], confident: false };
  }

  // ---------- splitting ----------
  const SPLIT_RE = /\s*(?:,|;|\n|\.(?=\s|$)|\band\b|\bthen\b|\bplus\b|\balso\b|\baur\b|\bafter that\b|&(?!m))\s*/;
  const CONTEXT_ONLY = /^(?:(?:all|everything|sab|both|paid|pay|via|using|through|by|with|in|on|from|the|of|it|them|was|were|is|done)\s*)*$/;

  function parse(input, opts) {
    opts = opts || {};
    const today = opts.today ? new Date(opts.today) : new Date();
    const cats = opts.cats || DEFAULT_CATS;
    const pays = opts.pays || DEFAULT_PAYS;
    const defaultPay = opts.defaultPay || pays[0] || 'UPI';
    const learned = opts.learned || {};
    const text = normalize(input);
    if (!text) return [];

    // Split on separators, but keep "and" inside things like "bread and butter 60" and "2 and a half"
    const rawPieces = text.split(SPLIT_RE).map(squash).filter(Boolean);
    const pieces = [];
    let carry = '';
    const globals = { date: null, pay: null, tags: [] };
    for (let i = 0; i < rawPieces.length; i++) {
      let p = rawPieces[i];
      if (carry) { p = carry + ' and ' + p; carry = ''; }
      if (findAmounts(findDate(p, today).text).length) { pieces.push(p); continue; }
      // no amount in this piece: is it context ("all via UPI", "paid in cash", "yesterday")?
      const d = findDate(p, today), py = findPay(d.text, pays), tg = findTags(py.text);
      const rest = cleanName(tg.text);
      const isAll = /\b(all|everything|sab|both)\b/.test(p);
      if (!rest || CONTEXT_ONLY.test(rest)) {
        if (isAll || !pieces.length) {
          if (d.date) globals.date = d.date;
          if (py.pay) globals.pay = py.pay;
          globals.tags.push(...tg.tags);
          if (!pieces.length) { /* leading context applies to everything */ }
        } else {
          pieces[pieces.length - 1] += ' ' + p; // attach to previous item
        }
        continue;
      }
      if (i < rawPieces.length - 1) carry = p; // a name waiting for its amount
      else if (pieces.length) pieces[pieces.length - 1] += ' and ' + p;
    }
    if (carry && pieces.length) pieces[pieces.length - 1] += ' and ' + carry;

    // A date said at the very start ("yesterday 200 lunch and 50 chai") applies to every item;
    // a date said inside one item ("1.2k dmart yesterday") applies only to that item.
    const sd = findDate(text, today);
    const leadDate = sd.date && sd.at >= 0 && sd.at <= 1 ? sd.date : null;

    const items = [];
    for (const piece of pieces) {
      const d = findDate(piece, today);
      const py = findPay(d.text, pays);
      const tg = findTags(py.text);
      let rest = tg.text;
      const amounts = findAmounts(rest);
      if (!amounts.length) continue;
      // one piece may still hold several amounts: "120 auto 30 tip" or "auto 120 tip 30"
      const segs = [];
      if (amounts.length === 1) segs.push({ amt: amounts[0], text: rest.slice(0, amounts[0].start) + ' ' + rest.slice(amounts[0].end) });
      else {
        const lead = cleanName(rest.slice(0, amounts[0].start));
        amounts.forEach((a, k) => {
          let from, to;
          if (lead) { from = k === 0 ? 0 : amounts[k - 1].end; to = a.start; segs.push({ amt: a, text: rest.slice(from, to) + ' ' + rest.slice(a.end, k === amounts.length - 1 ? rest.length : a.end) }); }
          else { from = a.end; to = k === amounts.length - 1 ? rest.length : amounts[k + 1].start; segs.push({ amt: a, text: rest.slice(a.start, a.start) + rest.slice(from, to) }); }
        });
      }
      for (const s of segs) {
        const nameRaw = cleanName(s.text);
        const c = categorize(nameRaw, cats, learned);
        const date = d.date || globals.date || leadDate || today;
        items.push({
          amount: s.amt.value,
          name: displayName(nameRaw) || c.cat,
          cat: c.cat,
          pay: py.pay || globals.pay || defaultPay,
          date: ymd(date),
          tags: Array.from(new Set([...tg.tags, ...globals.tags])),
          confident: c.confident && !!nameRaw,
          parsedCat: c.cat
        });
      }
    }
    return items;
  }

  // Remember the user's choice so the same words get the same category next time.
  function learn(learned, entry) {
    const key = String(entry.name || '').toLowerCase().trim();
    if (!key) return learned;
    learned[key] = entry.cat;
    if (entry.parsedCat && entry.parsedCat !== entry.cat) {
      for (const w of key.split(/\s+/)) if (w.length >= 3 && !FILLERS.has(w) && w !== 'and') learned['w:' + w] = entry.cat;
    }
    const keys = Object.keys(learned);
    if (keys.length > 3000) for (const k of keys.slice(0, keys.length - 3000)) delete learned[k];
    return learned;
  }

  const api = { parse, learn, normalize, categorize, ymd, DEFAULT_CATS, DEFAULT_PAYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KharchaParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
