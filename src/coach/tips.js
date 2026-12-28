// tips.js - the lessons on the Tips page. `ok` lists the accepted answers; tips-test.js checks them against the coach.
const OPEN = '4 ? ? ? ? ? / ? 7 ? ? ? ? / ? ? 1 ? ? ? / ? ? ? 9 ? ?', LATE = '3 1 0 5 . . / 2 0 9 4 ? . / 6 1 ? 3 0 . / 0 ? 4 1 ? .';
const slotOf = s => (+s[0] - 1) + 'ABCDEF'.indexOf(s[1]) * 4; // '2C' is row 2, column C
const readBoard = t => { const see = Array(24).fill(30); t.split('/').forEach((r, y) => r.trim().split(/\s+/).forEach((v, x) => { see[x * 4 + y] = v === '?' ? 20 : v === '.' ? 30 : +v; })); return see; };
const hiddenBut = (board, ...not) => readBoard(board).map((v, i) => v === 20 ? (i % 4 + 1) + 'ABCDEF'[i >> 2] : '').filter(s => s && !not.includes(s));
const step = (kind, board, card, say, ok, why, more = {}) => ({ kind, board, card, say, ok, why, ...more });
const LESSONS = [
  { id: 'low', title: 'When to leave the discard', steps: [step('take', OPEN, 3, 'The discard is a 3. Take it, or draw?', ['draw'], 'The 3 isn\u2019t 1 or lower, and it matches nothing you show. An unknown card gives you more chances.')] },
  { id: 'pair', title: 'Take a card that makes a pair', steps: [
    step('take', OPEN, 7, 'The discard is a 7. Take it, or draw?', ['take'], 'You already have a 7, so it can make a pair.'),
    step('place', OPEN, 7, 'You took the 7. Where does it go?', ['1B', '3B', '2A', '2C'], 'A hidden card touching your 7. That saves 20 \u2212 7, plus about 5 for the pair: 18 in all.'),
    step('second', OPEN.replace('7 ?', '7 7'), 8, 'You put it at 2C and an 8 came out. Now what?', hiddenBut(OPEN, '2C'), 'Flip another hidden card with it. That saves 13 \u2212 8 = 5.', { from: '2C' })] },
  { id: 'cover', title: 'Early on, flip hidden cards', steps: [
    step('place', OPEN, 12, 'You drew a 12. Where does it go?', hiddenBut(OPEN), 'Even a 12 goes on a hidden card. That saves 20 \u2212 12 = 8, and you get to use what\u2019s underneath.'),
    step('second', OPEN.replace('9 ? ?', '9 ? 12'), 4, 'You flipped 4F and a 4 came out. Now what?', ['1B', '2A'], 'Flip the hidden card touching your 4. That saves 13 \u2212 4, plus about 3 for the pair: 12 in all.', { from: '4F' })] },
  { id: 'uncover', title: 'Later, flip first, then dump your highest', steps: [
    step('place', LATE, 2, 'You drew a 2. Where does it go?', hiddenBut(LATE), 'A hidden card, not straight on the 9. What comes out gets a chance to replace the 9.', { fine: ['4C'] }),
    step('second', LATE.replace('1 ? .', '1 2 .'), 4, 'You flipped 4E and a 4 came out. Now what?', ['2C'], 'Put it on the 9. One turn replaced a hidden card and the 9 with a 2 and a 4.', { from: '4E' }),
    step('second', LATE.replace('1 ? .', '1 2 .'), 12, 'What if a 12 had come out instead?', ['discard'], 'Discard it. You just got rid of a hidden 12.', { from: '4E' })] },
  { id: 'back', title: 'Put a card straight back', steps: [
    step('place', LATE, 11, 'You drew an 11. Where does it go?', hiddenBut(LATE), 'Still a hidden card. You can take the 11 back out.'),
    step('second', LATE.replace('1 ? .', '1 11 .'), 8, 'You flipped 4E and an 8 came out. Now what?', ['4E'], 'Put the 8 back at 4E and discard the 11. That saves 11 \u2212 8 = 3. Putting it on the 9 saves only 1.', { from: '4E' })] },
  { id: 'free', title: 'Free a card that finishes a set', steps: [
    step('place', '8 1 0 5 . . / 2 8 9 4 ? . / 8 1 ? 3 0 . / 0 ? 4 1 ? .', 3, 'You drew a 3. Look at your 8s. Where does it go?', ['2B'], 'On the 8 at 2B, to free it. That saves 5 now, and the 8 has somewhere better to go.'),
    step('second', '8 1 0 5 . . / 2 3 9 4 ? . / 8 1 ? 3 0 . / 0 ? 4 1 ? .', 8, 'The 8 came out. Now what?', ['2A'], 'It finishes three 8s in column A. That saves 2 + 16 = 18, so the whole turn saves 23.', { from: '2B' })] },
  { id: 'set', title: 'Finish a set from the discard', steps: [
    step('take', '3 1 0 5 . . / 2 0 9 4 ? . / 6 1 6 3 0 . / 0 ? 4 1 ? .', 6, 'The discard is a 6. Take it, or draw?', ['take'], 'You have 6 _ 6 in row 3, so it finishes a set.'),
    step('place', '3 1 0 5 . . / 2 0 9 4 ? . / 6 1 6 3 0 . / 0 ? 4 1 ? .', 6, 'Where does the 6 go?', ['3B'], 'Between the other two. Three 6s are removed, which saves 1 + 12 = 13.'),
    step('second', '3 1 . . . . / 2 0 0 5 . . / 3 0 9 4 ? . / 0 ? 4 1 ? .', 1, 'The rest slid left and down, and the 1 came out. Now what?', ['3C'], 'Put it on the 9 for another 8. The whole turn saves 21.')] },
  { id: 'neg', title: 'Don\u2019t finish a set of negatives', steps: [step('place', '-2 1 0 5 . . / -2 0 9 4 ? . / 6 1 ? 3 0 . / 0 ? 4 1 ? .', -2, 'You drew a \u22122. Where does it go?', hiddenBut(LATE), 'On a hidden card. At 3A it would make three \u22122s. They\u2019d be removed, and you\u2019d lose 6 good points.', { fine: ['4C'] })] },
  { id: 'pass', title: 'One hidden card left', steps: [step('place', '3 1 0 2 . . / 2 0 1 4 . . / 6 1 5 3 . . / 0 0 4 ? . .', 8, 'You drew an 8. Where does it go?', ['discard'], 'Pass. Flipping your last hidden card ends the round, and you show 32 points, which is too many. The 8 is higher than everything you show.', { fine: ['2D'] })] },
  { id: 'out', title: 'Go out, or wait?', steps: [
    step('out', '', 0, 'You\u2019d finish with 14. Your closest opponent shows 38, with 1 hidden card. Their highest card is a 9.', ['go'], 'Guess their score: 38 + 5 \u2212 9 = 34. You\u2019d be 20 ahead, so go out.', { mine: 14, show: 38, hid: 1, high: 9 }),
    step('out', '', 0, 'Same 14 for you. This time they show 20, with 1 hidden card and a 9 as their highest.', ['wait'], 'Guess their score: 20 + 5 \u2212 9 = 16. You\u2019re only 2 ahead. If they get to 13 or lower, your 14 doubles to 28.', { mine: 14, show: 20, hid: 1, high: 9 })] },
  { id: 'final', title: 'Your last turn', steps: [
    step('place', LATE, 3, 'Someone went out, so this is your last turn. You drew a 3. Where does it go?', hiddenBut(LATE), 'Flip a hidden card, so you can still use what comes out. That\u2019s slightly better than going straight for the 9. Pairs are worth nothing now.', { last: true, fine: readBoard(LATE).map((v, i) => v < 20 && v !== 3 ? (i % 4 + 1) + 'ABCDEF'[i >> 2] : '').filter(Boolean) }),
    step('second', LATE.replace('1 ? .', '1 3 .'), 5, 'You flipped 4E and a 5 came out. Now what?', ['2C'], 'Put it on your highest card, the 9. That saves 4.', { from: '4E', last: true })] },
];
if (typeof module !== 'undefined') module.exports = { LESSONS, slotOf, readBoard };
