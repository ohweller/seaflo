// rules.h - the house rules. Nothing here knows about any strategy.
//
// Below is our house game. Every number and choice in it that can be switched is in options.h.
//
// Deal:   4 rows x 6 columns each, face down, one card per row turned up (four different columns).
// Turn:   take the top discard or draw. That card replaces one of your cards; the card that comes out may
//         replace a second card, or go straight back; the last card out is discarded, which ends the turn.
//         Drawing and discarding with no change is a pass.
// Sets:   three equal face-up cards touching in a row or a column are removed (a fourth stays). The rest then
//         slide: all left then down, or all down then left - the owner picks. New sets made by sliding go too.
// Ending: when a player has no hidden cards, everyone else gets one more turn. Then all cards are turned up
//         and scored; the player who went out doubles a positive score unless it is strictly the lowest.
#pragma once
#include "options.h"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#if defined(__SSSE3__)
#include <immintrin.h>
#elif defined(__ARM_NEON) && defined(__aarch64__)
#include <arm_neon.h>
#endif

constexpr int VALUES = 15, SLOTS = 24, USED = (CARDS + 3) / 4 * 4; // a View always has 24 slots, those past CARDS stay EMPTY; USED: slots worth looping over, in fours
constexpr int TEN = 10 * DECK_SCALE, COUNT[VALUES] = {TEN / 2, TEN, TEN * 3 / 2, TEN, TEN, TEN, TEN, TEN, TEN, TEN, TEN, TEN, TEN, TEN, TEN}; // of -2, -1, 0, 1 ... 12
constexpr double MEAN = 760. / 150;                                                      // average card
constexpr int8_t HIDDEN = 20, EMPTY = 30;                                                 // codes in a View
constexpr int at(int row, int col) { return col * ROWS + row; }                           // slot number; row 3 is the bottom

struct Rng { // splitmix64
    uint64_t s;
    explicit Rng(uint64_t seed) : s(seed * 0x9E3779B97F4A7C15ull + 77) { s = next() ^ seed; } // scrambled, or seed + 1 would give the same numbers one step later
    uint64_t next() {
        uint64_t z = (s += 0x9E3779B97F4A7C15ull);
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull; z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
        return z ^ (z >> 31);
    }
    int below(int n) { return (int)((unsigned __int128)next() * n >> 64); }
};

struct Lines { // every run of SET slots that may be a set, and which of them pass through each slot
    int n = 0, slot[28][SET], through[CARDS][6], count[CARDS] = {}, start[CARDS][2]; // start: the line going right / down from a slot
    constexpr Lines() : slot(), through(), start() {
        for (int c = 0; c < COLS; c++) for (int r = 0; r < ROWS; r++) {
            if (ROW_SETS && c + SET <= COLS) add(at(r, c), ROWS);
            if (COL_SETS && r + SET <= ROWS) add(at(r, c), 1);
        }
    }
    constexpr void add(int a, int step) { for (int k = 0; k < SET; k++) { int s = a + k * step; slot[n][k] = s; through[s][count[s]++] = n; } start[a][step == 1] = n; n++; }
};
inline constexpr Lines LINES;

// Sets of slots are also kept as masks (bit = slot number), so one operation looks at the whole board.
constexpr uint32_t ALL = (1u << CARDS) - 1;
constexpr uint32_t rowsBelow(int n) { uint32_t m = 0; for (int i = 0; i < CARDS; i++) if (i % ROWS + n < ROWS) m |= 1u << i; return m; } // slots with n more rows under them
constexpr uint32_t ONE_BELOW = rowsBelow(1), TWO_BELOW = rowsBelow(2), LINE_BELOW = rowsBelow(SET - 1);
constexpr uint32_t rowMask() { uint32_t m = 0; for (int c = 0; c < COLS; c++) m |= 1u << at(0, c); return m; }
constexpr uint32_t ROW = rowMask();                                                       // the top row

struct View { // what everyone can see of a board
    int8_t v[SLOTS];
    int8_t& operator[](int i) { return v[i]; }
    int8_t operator[](int i) const { return v[i]; }
#if defined(__SSSE3__)
    __m128i lo() const { return _mm_loadu_si128((const __m128i*)v); }
    __m128i hi() const { return _mm_loadl_epi64((const __m128i*)(v + 16)); }
    static uint32_t bits(__m128i a, __m128i b) { return (_mm_movemask_epi8(a) | (uint32_t)_mm_movemask_epi8(b) << 16) & ALL; }
    uint32_t showing(int card) const { auto c = _mm_set1_epi8(card); return bits(_mm_cmpeq_epi8(lo(), c), _mm_cmpeq_epi8(hi(), c)); }
    uint32_t faceUp() const { auto c = _mm_set1_epi8(HIDDEN); return bits(_mm_cmplt_epi8(lo(), c), _mm_cmplt_epi8(hi(), c)); }
    template <int D> uint32_t sameAs() const { return bits(_mm_cmpeq_epi8(lo(), _mm_alignr_epi8(hi(), lo(), D)), _mm_cmpeq_epi8(hi(), _mm_srli_si128(hi(), D))) & ALL >> D; }
#elif defined(__ARM_NEON) && defined(__aarch64__)
    int8x16_t lo() const { return vld1q_s8(v); }
    int8x16_t hi() const { return vcombine_s8(vld1_s8(v + 16), vdup_n_s8(0)); }
    static uint32_t bits(uint8x16_t a, uint8x16_t b) { // one bit per byte that is all ones
        const uint8x16_t bit = vreinterpretq_u8_u64(vdupq_n_u64(0x8040201008040201ull)); uint8x16_t x = vpaddq_u8(vandq_u8(a, bit), vandq_u8(b, bit)); x = vpaddq_u8(x, x);
        return vgetq_lane_u32(vreinterpretq_u32_u8(vpaddq_u8(x, x)), 0) & ALL;
    }
    uint32_t showing(int card) const { auto c = vdupq_n_s8(card); return bits(vceqq_s8(lo(), c), vceqq_s8(hi(), c)); }
    uint32_t faceUp() const { auto c = vdupq_n_s8(HIDDEN); return bits(vcltq_s8(lo(), c), vcltq_s8(hi(), c)); }
    template <int D> uint32_t sameAs() const { auto z = vdupq_n_s8(0); return bits(vceqq_s8(lo(), vextq_s8(lo(), hi(), D)), vceqq_s8(hi(), vextq_s8(hi(), z, D))) & ALL >> D; }
#else
    uint32_t showing(int card) const { uint32_t m = 0; for (int i = 0; i < CARDS; i++) m |= (uint32_t)(v[i] == card) << i; return m; }
    uint32_t faceUp() const { uint32_t m = 0; for (int i = 0; i < CARDS; i++) m |= (uint32_t)(v[i] < HIDDEN) << i; return m; }
    template <int D> uint32_t sameAs() const { uint32_t m = 0; for (int i = 0; i + D < CARDS; i++) m |= (uint32_t)(v[i] == v[i + D]) << i; return m; } // slots equal to the slot D further on
#endif
    bool isSet(int line) const { const int* s = LINES.slot[line]; bool same = v[s[0]] < HIDDEN; for (int k = 1; k < SET; k++) same = same && v[s[0]] == v[s[k]]; return same; }
    int findSet() const { // the first set in LINES order, or -1
        uint32_t up = faceUp(), r = ROW_SETS ? sameAs<ROWS>() : 0, d = COL_SETS ? sameAs<1>() : 0, right = r & r >> ROWS & up, down = d & d >> 1 & LINE_BELOW & up;
        if constexpr (SET == 4) { right &= r >> 2 * ROWS; down &= d >> 2; }
        uint32_t any = right | down;
        if (!any) return -1;
        int i = __builtin_ctz(any); return LINES.start[i][!(right >> i & 1)];
    }
};
// Removes a line and slides, as far as the options say so. If asked for, from[i] is where the card now in slot i came from (-1: empty).
inline void removeAndSlide(View& w, int line, bool downFirst, int8_t* from = nullptr) {
    uint32_t filled = ALL & ~w.showing(EMPTY); for (int s : LINES.slot[line]) { w[s] = EMPTY; filled &= ~(1u << s); }
    if (from) for (int i = 0; i < CARDS; i++) from[i] = i;
    auto move = [&](int to, int i) { w[to] = w[i]; w[i] = EMPTY; if (from) from[to] = from[i]; };
    if constexpr (!SLIDE) {
        if (int first = LINES.slot[line][0]; WHOLE_COLUMN && LINES.slot[line][1] == first + 1) for (int i = first + ROWS; i < CARDS; i++) move(i - ROWS, i);
        if (from) for (int i = 0; i < CARDS; i++) if (w[i] == EMPTY) from[i] = -1;
        return;
    }
    auto left = [&] { // a card with a gap on its left goes to the column given by how many cards are left of it
        uint32_t gap = ALL & ~filled, was = filled; gap |= gap << ROWS; gap |= gap << 2 * ROWS; gap |= gap << 4 * ROWS;
        for (uint32_t m = was & gap; m; m &= m - 1) { int i = __builtin_ctz(m), to = at(i % ROWS, __builtin_popcount(was & ROW << i % ROWS & ((1u << i) - 1))); move(to, i); filled ^= 1u << i | 1u << to; }
    };
    auto down = [&] { // the same towards the bottom row, lowest cards first
        uint32_t gap = ALL & ~filled, was = filled; gap |= gap >> 1 & ONE_BELOW; gap |= gap >> 2 & TWO_BELOW;
        for (uint32_t m = was & gap; m;) { int i = 31 - __builtin_clz(m), bottom = ROWS == 3 ? i / 3 * 3 + 2 : i | (ROWS - 1), to = bottom - __builtin_popcount(was >> (i + 1) & ((1u << (bottom - i)) - 1)); m ^= 1u << i; move(to, i); filled ^= 1u << i | 1u << to; }
    };
    if (downFirst) { down(); left(); } else { left(); down(); }
    if (from) for (int i = 0; i < CARDS; i++) if (w[i] == EMPTY) from[i] = -1;
}

struct Board {
    int8_t card[SLOTS]; // true values, hidden or not
    View see; int hidden, points; // what shows; cards face down; sum of cards face up
};

struct Player; struct Game;
struct Player { // What a strategy must answer. -1 means "no slot".
    virtual ~Player() {}
    virtual int take(const Game&) = 0;                      // slot for the top discard, or -1 to draw instead
    virtual int place(const Game&, int card) = 0;           // slot for the drawn card, or -1 to pass, or flipping(slot) to discard it and turn
                                                            // that hidden card up. Only what PASS and FLIPS_ON_DISCARD allow
    virtual int second(const Game&, int card, int from) = 0; // slot for the card that came out of `from` (== from puts it back;
                                                            // from is -1 if a set was just removed), or -1 to discard it. Not asked with SWAPS=1
    virtual bool downFirst(const Game&, const View& leftDown, const View& downLeft) = 0; // which way to slide
};
constexpr int flipping(int slot) { return -2 - slot; } // its own inverse
struct NoLog { template <class... A> void operator()(const char*, A...) {} };

constexpr int OPENINGS[][4] = {{0, 1, 2, 3}, {0, 0, 0, 0}, {5, 5, 5, 5}, {2, 3, 4, 5}, {3, 2, 1, 0}, {0, 2, 4, 5}, {0, 0, 1, 1}, {0, 3, 0, 3}, {2, 2, 2, 2}, {0, 1, 0, 1}}; // column turned up in each row, top to bottom (wraps round on narrower boards; flips after the first ROWS go one column further)
struct Game {
    int8_t opening[MAX_PLAYERS] = {}; // which of OPENINGS each player uses
    Board board[MAX_PLAYERS];
    int8_t deck[DECK], pile[DECK];
    int players, deckN, pileN, turn, ender, left, turns;
    int raw[MAX_PLAYERS], score[MAX_PLAYERS], sets[MAX_PLAYERS];
    bool over;
    int8_t st[MAX_PLAYERS][DECK]; int sn[MAX_PLAYERS]; // the shuffled deck, split into one draw stack per seat: the same game, but one player's
                                                       // choice to draw or not no longer changes what the others draw, so paired comparisons are less noisy

    int top() const { return pile[pileN - 1]; }
    const Board& mine() const { return board[turn]; }

    void deal(int n, int starter, Rng& r) {
        players = n; deckN = pileN = 0; turn = starter; ender = -1; left = turns = 0; over = false;
        for (int v = 0; v < VALUES; v++) for (int k = 0; k < COUNT[v]; k++) deck[deckN++] = v - 2;
        for (int p = 0; p < n; p++) { Board& b = board[p]; b.hidden = CARDS; b.points = sets[p] = 0; for (int i = 0; i < CARDS; i++) { b.card[i] = pull(r); b.see[i] = HIDDEN; } for (int i = CARDS; i < SLOTS; i++) { b.card[i] = 0; b.see[i] = EMPTY; } }
        for (int p = 0; p < n; p++) for (int k = 0; k < START_FLIPS; k++) reveal(board[p], at(k % ROWS, (OPENINGS[(int)opening[p]][k % ROWS] + k / ROWS) % COLS));
        if constexpr (START_FLIPS > ROWS) for (int p = 0; p < n; p++) removeSets(p, nullptr, NoLog()); // a set may have been dealt
        pile[pileN++] = pull(r); split(r);
    }
    int draw(Rng& r) {
        if (!deckN) { int t = top(); deckN = pileN - 1; memcpy(deck, pile, deckN); pile[0] = t; pileN = 1; split(r); }
        int p = turn; for (int q = 0; q < players; q++) if (!sn[turn] && sn[q] > sn[p]) p = q; // own stack empty: the fullest one
        deckN--; return st[p][--sn[p]];
    }
    int replace(int i, int v) { // put card v on slot i of the current player; returns the card that came out
        Board& b = board[turn]; int out = b.card[i];
        if (b.see[i] == HIDDEN) b.hidden--; else b.points -= out;
        b.card[i] = b.see[i] = v; b.points += v; return out;
    }
    int flip(int i) { reveal(board[turn], i); return board[turn].card[i]; }
    template <class Log> bool removeSets(int p, Player* who, Log&& log) { // who == nullptr: slide for the fewest points
        Board& b = board[p]; int line; bool any = false;
        while ((line = b.see.findSet()) >= 0) {
            View w[2] = {b.see, b.see}; int8_t from[2][CARDS], was[CARDS]; int v = b.card[LINES.slot[line][0]];
            for (int k = 0; k < 2; k++) removeAndSlide(w[k], line, k, from[k]);
            bool k = memcmp(&w[0], &w[1], sizeof(View)) && (who ? who->downFirst(*this, w[0], w[1]) : settled(w[1]) < settled(w[0]));
            memcpy(was, b.card, CARDS); b.see = w[k]; b.points -= SET * v; for (int i = 0; i < CARDS; i++) b.card[i] = from[k][i] < 0 ? 0 : was[(int)from[k][i]];
            for (int j = 0; j < SET; j++) pile[pileN++] = v;
            sets[p]++; any = true; log("set", v, line, (int)k);
        }
        return any;
    }
    template <class Log = NoLog> void endTurn(Log&& log = Log()) {
        turns++;
        if (ender < 0 && !board[turn].hidden) { ender = turn; left = players; }
        if ((ender >= 0 && --left <= 0) || turns > 120 * players) return finish(log); // the cap stops endless passing
        turn = (turn + 1) % players;
    }
private:
    int pull(Rng& r) { int k = r.below(deckN), v = deck[k]; deck[k] = deck[--deckN]; return v; } // lazy shuffle
    void split(Rng& r) { for (int p = 0; p < players; p++) sn[p] = 0; int n = deckN; for (int k = 0; k < n; k++) { int p = k % players; st[p][sn[p]++] = pull(r); } deckN = n; }
    static void reveal(Board& b, int i) { b.see[i] = b.card[i]; b.hidden--; b.points += b.card[i]; }
    static int settled(View w) { // points left after removing every set in the best order of slides
        int line = w.findSet(); if (line < 0) { int s = 0; for (int8_t x : w.v) if (x < HIDDEN) s += x; return s; }
        View q = w; removeAndSlide(w, line, false); removeAndSlide(q, line, true); return std::min(settled(w), settled(q));
    }
    template <class Log> void finish(Log&& log) {
        over = true;
        for (int p = 0; p < players; p++) {
            Board& b = board[p]; if (b.hidden) { for (int i = 0; i < CARDS; i++) if (b.see[i] == HIDDEN) reveal(b, i); log("reveal", p); }
            removeSets(p, nullptr, log); raw[p] = score[p] = b.points;
        }
        if (ender >= 0 && raw[ender] > 0)
            for (int p = 0; p < players; p++) if (p != ender && raw[p] < raw[ender]) { score[ender] *= 2; break; }
    }
};

// The turn once a card is in hand: put it on `slot` (-1 passes, flipping(i) turns up card i instead), use what comes out, discard, next player.
// `log(event, value, slot, cameOut, wasHidden)` sees every step; for "set" it is (value, line, downFirst). NoLog compiles away.
template <class Log = NoLog> void finishTurn(Game& g, Player& p, int card, int slot, Log&& log = Log()) {
    bool removed = false, cleared = false; // by the latest swap; at any time this turn
    auto put = [&](const char* name, int i) {
        bool was = g.mine().see[i] == HIDDEN; int v = card; card = g.replace(i, v); log(name, v, i, card, was);
        removed = g.removeSets(g.turn, &p, log); cleared |= removed;
    };
    if (FLIPS_ON_DISCARD && slot < -1) { int i = flipping(slot), v = g.flip(i); log("flip", v, i); removed = g.removeSets(g.turn, &p, log); cleared |= removed; }
    else if (slot < 0) log("pass", card);
    else {
        put("swap1", slot);
        int next = SWAPS == 2 ? p.second(g, card, removed ? -1 : slot) : -1;
        if (next >= 0) put(!removed && next == slot ? "putback" : "swap2", next);
    }
    g.pile[g.pileN++] = card;
    if (cleared) for (int k = 0, n = g.pileN - 1; k < SET; k++, n--) std::swap(g.pile[n], g.pile[n - 1]); // a removed set goes on top of the discard
    if (slot != -1) log("discard", card, -1, 0, removed);
    g.endTurn(log);
}
template <class Log = NoLog> void playTurn(Game& g, Player& p, Rng& r, Log&& log = Log()) {
    int slot = p.take(g), card;
    if (slot >= 0) { card = g.pile[--g.pileN]; log("take", card); }
    else { card = g.draw(r); log("draw", card); slot = p.place(g, card); }
    finishTurn(g, p, card, slot, log);
}
