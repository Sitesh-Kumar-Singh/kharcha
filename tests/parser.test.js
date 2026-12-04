// Run with: node tests/parser.test.js
const P = require('../js/parser.js');
const today = new Date(2026, 11, 3); // Thu 3 Dec 2026
const opts = { today, pays: ['UPI', 'HDFC card', 'Cash'], defaultPay: 'UPI' };
let fail = 0, pass = 0;
function check(input, expected, extra) {
  const got = P.parse(input, Object.assign({}, opts, extra || {}));
  const simple = got.map((g) => ({ amount: g.amount, name: g.name, cat: g.cat, pay: g.pay, date: g.date, ...(g.tags.length ? { tags: g.tags } : {}) }));
  const ok = expected.length === simple.length && expected.every((e, i) => Object.keys(e).every((k) => JSON.stringify(e[k]) === JSON.stringify(simple[i][k])));
  if (ok) pass++; else { fail++; console.log('FAIL:', input, '\n  want', JSON.stringify(expected), '\n  got ', JSON.stringify(simple)); }
}
const T = '2026-12-03', Y = '2026-12-02';

check('466 Uber via UPI, 320 Swiggy dinner and 150 fruits in cash', [
  { amount: 466, name: 'Uber', cat: 'Transport', pay: 'UPI', date: T },
  { amount: 320, name: 'Swiggy dinner', cat: 'Food', pay: 'UPI' },
  { amount: 150, name: 'Fruits', cat: 'Groceries', pay: 'Cash' }]);
check('Spent 250 on auto', [{ amount: 250, name: 'Auto', cat: 'Transport' }]);
check('paid ₹1,240 at DMart yesterday', [{ amount: 1240, name: 'DMart', cat: 'Groceries', date: Y }]);
check('1.2k groceries at dmart and 80 chai yesterday', [
  { amount: 1200, cat: 'Groceries', date: T }, { amount: 80, name: 'Chai', cat: 'Food', date: Y }]);
check('yesterday 200 lunch and 50 chai', [{ amount: 200, date: Y }, { amount: 50, date: Y }]);
check('466 uber, 1.2k dmart yesterday, flowers 300', [{ amount: 466, date: T }, { amount: 1200, date: Y }, { amount: 300, date: T }]);
check('bread and butter 60', [{ amount: 60, name: 'Bread and butter', cat: 'Groceries' }]);
check('120 auto 30 tip', [{ amount: 120, name: 'Auto', cat: 'Transport' }, { amount: 30, name: 'Tip' }]);
check('auto 120 tip 30', [{ amount: 120, name: 'Auto' }, { amount: 30, name: 'Tip' }]);
check('two fifty for lunch', [{ amount: 250, name: 'Lunch', cat: 'Food' }]);
check('fifteen hundred rupees electricity bill', [{ amount: 1500, cat: 'Bills' }]);
check('rent 18000 on 1st', [{ amount: 18000, name: 'Rent', cat: 'Rent', date: '2026-12-01' }]);
check('netflix 649 with hdfc card', [{ amount: 649, name: 'Netflix', cat: 'Bills', pay: 'HDFC card' }]);
check('credit card bill 5000', [{ amount: 5000, cat: 'Bills', pay: 'UPI' }]);
check('2 kg tomatoes 80', [{ amount: 80, cat: 'Groceries' }]);
check('swigy 300', [{ amount: 300, cat: 'Food' }]);
check('swiggy instamart 540', [{ amount: 540, cat: 'Groceries' }]);
check('petrol 500 last monday', [{ amount: 500, cat: 'Transport', date: '2026-11-30' }]);
check('movie 400 on saturday', [{ amount: 400, cat: 'Fun', date: '2026-11-28' }]);
check('haircut 200 cash', [{ amount: 200, name: 'Haircut', cat: 'Personal', pay: 'Cash' }]);
check('medicines 340 on 28th november', [{ amount: 340, cat: 'Health', date: '2026-11-28' }]);
check('uber 466, paid via upi', [{ amount: 466, pay: 'UPI' }]);
check('swiggy 320 and zomato 280, all in cash', [{ amount: 320, pay: 'Cash' }, { amount: 280, pay: 'Cash' }]);
check('chai 20 #office', [{ amount: 20, tags: ['office'] }]);
check('uber 300 hashtag office', [{ amount: 300, tags: ['office'] }]);
check('rs.500 gift for mom', [{ amount: 500, cat: 'Shopping' }]);
check('500rs flowers', [{ amount: 500, name: 'Flowers', cat: 'Other' }]);
check('kal 200 ka petrol', [{ amount: 200, cat: 'Transport', date: Y }]);
check('3 days ago dinner 900', [{ amount: 900, cat: 'Food', date: '2026-11-30' }]);
check('flight to delhi 5.5k', [{ amount: 5500, cat: 'Travel' }]);
check('nothing here', []);
check('300 on 2 coffees', [{ amount: 300, name: '2 coffees', cat: 'Food' }]);
check('paid 466 to uber through gpay', [{ amount: 466, name: 'Uber', pay: 'UPI' }]);
check('swiggy 320 zomato 280', [{ amount: 320, name: 'Swiggy' }, { amount: 280, name: 'Zomato' }]);
check('rent 1,00,000', [{ amount: 100000, cat: 'Rent' }]);
check('ola 230 phonepe and metro 40 cash', [{ amount: 230, pay: 'UPI' }, { amount: 40, name: 'Metro', pay: 'Cash' }]);
check('electricity bill 1840 paid by hdfc', [{ amount: 1840, cat: 'Bills', pay: 'HDFC card' }]);
check('Coffee at Starbucks 2 lakh', [{ amount: 200000, cat: 'Food' }]);
// learning
const learned = {};
P.learn(learned, { name: 'Flowers', cat: 'Personal', parsedCat: 'Other' });
check('flowers 300', [{ amount: 300, cat: 'Personal' }], { learned });
check('rose flowers 300', [{ amount: 300, cat: 'Personal' }], { learned });
// custom category
check('dog food 900', [{ amount: 900, cat: 'Pets' }], { cats: P.DEFAULT_CATS.concat([{ name: 'Pets', color: '#000' }]), learned: { 'w:dog': 'Pets' } });

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
