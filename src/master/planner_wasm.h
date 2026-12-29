// planner.h - the two-swap planner. A strategy is a set of named numbers (Params), read from strategies.txt.
//
// It scores a board in points, the way a person would: visible cards at face value, a hidden card at
// `hidden_*`, and a discount for every two equal cards that need just one more to make a set. Each turn it
// compares every first swap together with the best use of the card that comes out. It never counts cards and
// never looks at hidden values.
//
// With SET=4 (options.h) the two matching discounts change meaning. In each row and each column the best run of four
// slots counts: three equal cards there, one short of a set, get `touching` off their points; two equal cards, two short,
// get `split`. Where they lie in the run does not matter. Runs with an empty slot count for nothing.
#pragma once
#include "rules.h"
#include <string>

#define PARAMS(X) /* name, default, lowest, highest, step */ \
    X(hidden_early, 9, 0, 25, .5)   /* what a hidden card counts as while you have many */ \
    X(hidden_late, 5, 0, 13, .5)    /* ... and once you have `switch_at` or fewer */ \
    X(switch_at, 11, 0, 22, 1) \
    X(touching, .3, 0, 1, .05)      /* two equal cards side by side: share of their points taken off */ \
    X(split, .2, 0, 1, .05)         /* two equal cards with one card between them: the same */ \
    X(high_early, 0, -1, 1, .05)    /* extra share for pairs of 10, 11 and 12 while you have many hidden */ \
    X(row_extra, 0, -1, 1, .05)     /* extra share for pairs lying in a row */ \
    X(col_extra, 0, -1, 1, .05)     /* ... and in a column */ \
    X(slide_rule, 0, 0, 2, 1)       /* 0: the slide that keeps the best board, 1: always left first, 2: always down first */ \
    X(fade, 3, 0, 12, 1)            /* those discounts shrink once someone has fewer hidden cards than this */ \
    X(match_lo, 1, 1, 12, 1) X(match_hi, 12, 1, 12, 1) /* values worth matching */ \
    X(take_gain, 4, 0, 15, 1)       /* take the discard only if it saves this many points */ \
    X(take_max, 0, -3, 12, 1)       /* ... and it is this low, or matches a card you show (12 = any card) */ \
    /* the next two only matter with SWAPS=2 */ \
    X(second_gain, 0, 0, 40, 1)     /* use the second swap only if it saves more than this (40 = never) */ \
    X(second_cover, 0, -6, 10, .5)  /* extra cost of putting the second card on a hidden one, unseen */ \
    X(pass_cost, 0, 0, 8, .5) \
    X(deny_low, 0, 0, 1.5, .25)     /* cost per point below 3 of leaving a low discard */ \
    X(deny_match, 0, 0, 12, 1)      /* cost of leaving the next player the card that finishes a set */ \
    X(out_points, 20, -9, 45, 1)    /* go out only at this total or less ... */ \
    X(out_lead, 10, 0, 25, 1)       /* ... and this far ahead of everyone (hidden cards count 5) */ \
    X(out_dump, 0, 0, 1, .25)       /* when judging that lead, take this share of each rival's highest card off their total */ \
    X(out_high, 12, 0, 12, 1)       /* never go out while still showing a card above this */ \
    X(out_push, 2, 0, 12, 1)        /* how many points going out is worth, once allowed */ \
    X(take_late, 0, 0, 22, 1)       /* with this many hidden cards or fewer, take any discard that beats an average draw ... */ \
    X(take_edge, 0, -4, 8, .5)      /* ... by this much */ \
    X(cover_right, 0, 0, 7, 1)      /* of hidden cards that look equally good, cover first: 0 furthest left, 1 furthest right, 2 beside the most face-up cards, 3 beside the fewest, 4 lowest right, 5 top row first, 6 bottom row first, 7 most face-up in line within two steps */

struct Params {
#define X(n, d, lo, hi, st) double n = d;
    PARAMS(X)
#undef X
};
struct Field { const char* name; double Params::*at; double def, lo, hi, step; };
inline const Field FIELDS[] = {
#define X(n, d, lo, hi, st) {#n, &Params::n, d, lo, hi, st},
    PARAMS(X)
#undef X
};

struct Near { // used by tips.h: for each slot, the slots one and two steps away in line, with what lies between or beyond
    struct Pair { int8_t other, need1, need2; bool touching, row; }; Pair p[CARDS][8] = {}; int n[CARDS] = {}; // needN: where a third card would go (-1: off the board)
    constexpr Near() {
        for (int c = 0; c < COLS; c++) for (int r = 0; r < ROWS; r++) for (int d = COL_SETS ? 0 : 2; d < (ROW_SETS ? 4 : 2); d++) {
            int dr = d == 0 ? 1 : d == 1 ? -1 : 0, dc = d == 2 ? 1 : d == 3 ? -1 : 0, i = at(r, c);
            auto on = [](int r, int c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS ? at(r, c) : -1; };
            int one = on(r + dr, c + dc), two = on(r + 2 * dr, c + 2 * dc), back = on(r - dr, c - dc);
            if (one >= 0) p[i][n[i]++] = {(int8_t)one, (int8_t)two, (int8_t)back, true, dc != 0};
            if (two >= 0) p[i][n[i]++] = {(int8_t)two, (int8_t)one, -1, false, dc != 0};
        }
    }
};
inline constexpr Near NEAR;
// The surroundings of slot i as a 17-bit window: bit 8 is slot i, bits 7 and 9 the slots above and below, 6 and 10 two away,
// 4 and 12 the slots left and right, 0 and 16 two away.
struct Window {
    uint32_t onBoard[CARDS] = {};
    constexpr Window() { for (int c = 0; c < COLS; c++) for (int r = 0; r < ROWS; r++) for (int d : {-2, -1, 1, 2}) {
        if (COL_SETS && r + d >= 0 && r + d < ROWS) onBoard[at(r, c)] |= 1u << (8 + d);
        if (ROW_SETS && c + d >= 0 && c + d < COLS) onBoard[at(r, c)] |= 1u << (8 + d * ROWS);
    } }
    uint32_t of(uint32_t slots, int i) const { return (uint64_t)slots << 8 >> i & onBoard[i]; }
    static constexpr int index(uint32_t w) { // packs the 8 bits used: below, 2 below, above, 2 above, right, 2 right, left, 2 left
        if constexpr (ROWS != 4) { // the same for boards of another height
            uint32_t x = COL_SETS ? (w >> 9 & 3) | (w >> 5 & 4) | (w >> 3 & 8) : 0;
            return ROW_SETS ? x | (w >> (8 + ROWS) & 1) << 4 | (w >> (8 + 2 * ROWS) & 1) << 5 | (w >> (8 - ROWS) & 1) << 6 | (w >> (8 - 2 * ROWS) & 1) << 7 : x;
        }
        return (w >> 9 & 3) | (w >> 5 & 4) | (w >> 3 & 8) | (w >> 8 & 16) | (w >> 11 & 32) | (w << 2 & 64) | (w << 7 & 128);
    }
};
inline constexpr Window WINDOW;

class Planner : public Player {
    static constexpr double NEVER = 1e9;
    Params w; double noise; Rng dice{12345};
    using Slots = double[USED]; using Values = double[VALUES];
    // set by look_at() for the current decision
    struct Seen { View look; int hiddenN, points; bool last = false, stuckHigh = false; double hid, touching, split, high, rowMore, colMore, swapMin, leave[VALUES], outLimit, rival; } s{{}, -1};
    double secondCover, total, ptsOf[EMPTY + 3], costOf[EMPTY + 3]; // by card + 2: points, and the cost of having to deal with it when covered
    Slots pts, pair, cost;                                       // the same for each slot, and its share in pairs
    // set by read(), only when a first swap is being chosen
    bool ready = false; double put[CARDS][VALUES];               // change in score from putting each card on each slot
    Values low1, low2, lowAt;                                    // best and runner-up slot for each card

    static uint32_t completing(uint32_t m) { // slots where one more card makes a set, given the slots m that show it
        if constexpr (SET == 4) { uint32_t x = 0; if (ROW_SETS) x |= threeOfFour(m, ROWS, ALL); if (COL_SETS) x |= threeOfFour(m, 1, LINE_BELOW); return x & ALL; }
        if constexpr (!COL_SETS) return ((m >> ROWS & m >> 2 * ROWS) | (m << ROWS & m << 2 * ROWS) | (m << ROWS & m >> ROWS)) & (ROW_SETS ? ALL : 0);
        if constexpr (!ROW_SETS) { uint32_t d = m >> 1 & ONE_BELOW, u = (m & ONE_BELOW) << 1; return (d & m >> 2 & TWO_BELOW) | (u & (m & TWO_BELOW) << 2) | (u & d); }
        uint32_t r = m >> ROWS, l = m << ROWS, d = m >> 1 & ONE_BELOW, u = (m & ONE_BELOW) << 1;
        return ((r & m >> 2 * ROWS) | (l & m << 2 * ROWS) | (l & r) | (d & m >> 2 & TWO_BELOW) | (u & (m & TWO_BELOW) << 2) | (u & d)) & ALL;
    }
    static uint32_t threeOfFour(uint32_t m, int step, uint32_t starts) { // the missing slot of every run of four that starts in `starts`
        uint32_t a = m, b = m >> step, c = m >> 2 * step, d = m >> 3 * step;
        return (b & c & d & starts) | (a & c & d & starts) << step | (a & b & d & starts) << 2 * step | (a & b & c & starts & ALL >> 3 * step) << 3 * step;
    }
    static uint32_t near(uint32_t m) { // slots whose value to the board can depend on a card in m: one or two steps away, or with SET=4 in the same row or column
        if constexpr (SET == 4) { uint32_t x = 0; for (int r = 0; r < ROWS && ROW_SETS; r++) if (m & ROW << r) x |= ROW << r; for (int c = 0; c < COLS && COL_SETS; c++) if (m & COLUMN << c * ROWS) x |= COLUMN << c * ROWS; return x; }
        if constexpr (!COL_SETS || !ROW_SETS) return ((ROW_SETS ? m >> ROWS | m << ROWS | m >> 2 * ROWS | m << 2 * ROWS : 0) | (COL_SETS ? (m >> 1 & ONE_BELOW) | (m & ONE_BELOW) << 1 | (m >> 2 & TWO_BELOW) | (m & TWO_BELOW) << 2 : 0)) & ALL;
        return (m >> ROWS | m << ROWS | m >> 2 * ROWS | m << 2 * ROWS | (m >> 1 & ONE_BELOW) | (m & ONE_BELOW) << 1 | (m >> 2 & TWO_BELOW) | (m & TWO_BELOW) << 2) & ALL;
    }
    static constexpr uint32_t COLUMN = (1u << ROWS) - 1;
    template <class F> static void each(uint32_t m, F f) { for (; m; m &= m - 1) f(__builtin_ctz(m)); }

    double share[2][256], shareFor[5] = {-9}; // share of the points taken off, by Window::index of the pairs a card makes; for low and high cards
    void fillShare() {
        const double now[5] = {s.touching, s.split, s.high, s.rowMore, s.colMore}; if (!memcmp(now, shareFor, sizeof now)) return;
        memcpy(shareFor, now, sizeof now);
        for (int high = 0; high < 2; high++) { double* t = share[high]; t[0] = 0; for (int k = 0; k < 8; k++) {
            double add = std::max(0., (k % 2 ? s.split : s.touching) + (high ? s.high : 0) + (k >= 4 ? s.rowMore : s.colMore)); // never a penalty for a pair
            for (int x = 0, n = 1 << k; x < n; x++) t[n + x] = t[x] + add;
        } }
    }
    // SET=4: the discount of the lines `from` to `to` for card v lying on the slots `same`, if those are the runs of one row or column
    double lane(uint32_t same, uint32_t filled, const uint32_t* run, int n, int v, double more) const {
        int k = 0; for (int j = 0; j < n; j++) if ((run[j] & filled) == run[j]) k = std::max(k, __builtin_popcount(run[j] & same));
        return k < 2 ? 0 : k == 2 ? std::max(0., s.split + more) * 2 * v : std::max(0., s.touching + more) * 3 * v;
    }
    double rowOf(uint32_t same, uint32_t filled, int r, int v) const {
        if constexpr (!ROW_SETS) return 0;
        uint32_t run[COLS]; int n = 0; for (int c = 0; c + SET <= COLS; c++) { run[n] = 0; for (int k = 0; k < SET; k++) run[n] |= 1u << at(r, c + k); n++; }
        return lane(same, filled, run, n, v, s.rowMore + (v >= 10 ? s.high : 0));
    }
    double colOf(uint32_t same, uint32_t filled, int c, int v) const { // SET=4 needs ROWS=4 here, so a column is one run
        uint32_t run = COLUMN << c * ROWS; return COL_SETS ? lane(same, filled, &run, 1, v, s.colMore + (v >= 10 ? s.high : 0)) : 0;
    }
    // discount from card v on slot i pairing with its neighbours, given the slots that show v and the slots that are not empty
    double bonus(uint32_t same, uint32_t filled, int i, int v) const {
        if (s.last || v >= HIDDEN || v < w.match_lo || v > w.match_hi) return 0;
        if constexpr (SET == 4) { // what the discounts of its row and column gain from this card
            uint32_t with = same | 1u << i, without = same & ~(1u << i); int r = i % ROWS, c = i / ROWS;
            return rowOf(with, filled, r, v) - rowOf(without, filled, r, v) + colOf(with, filled, c, v) - colOf(without, filled, c, v);
        }
        return share[v >= 10][Window::index(WINDOW.of(same, i) & (filled == roomFor ? room[i] : roomAt(filled, i)))] * 2 * v;
    }
    uint32_t room[CARDS], roomFor = 0; // roomAt() of every slot of the current board
    static uint32_t roomAt(uint32_t filled, int i) { // the window of cards that can pair with slot i: a third card must still fit beside the two
        uint32_t f = WINDOW.of(filled, i);
        if constexpr (ROWS != 4 || !COL_SETS || !ROW_SETS) {
            uint32_t x = COL_SETS ? ((f >> 1 | f << 2) & 1 << 9) | (f << 1 & 1 << 10) | ((f << 1 | f >> 2) & 1 << 7) | (f >> 1 & 1 << 6) : 0; constexpr int R = ROWS;
            return ROW_SETS ? x | ((f >> R | f << 2 * R) & 1 << (8 + R)) | (f << R & 1 << (8 + 2 * R)) | ((f << R | f >> 2 * R) & 1 << (8 - R)) | (f >> R & 1 << (8 - 2 * R)) : x;
        }
        return ((f >> 1 | f << 2) & 1 << 9) | (f << 1 & 1 << 10) | ((f << 1 | f >> 2) & 1 << 7) | (f >> 1 & 1 << 6)
                      | ((f >> 4 | f << 8) & 1 << 12) | (f << 4 & 1 << 16) | ((f << 4 | f >> 8) & 1 << 4) | (f >> 4 & 1);
    }
    double bonus(const View& q, int i, int v) const { return v >= HIDDEN ? 0 : bonus(q.showing(v), ALL & ~q.showing(EMPTY), i, v); }
    double whole(const View& q, double* pts, double* pair) const { // score of a board; also fills in each slot's points and bonus
        for (int i = 0; i < USED; i++) { pts[i] = ptsOf[q[i] + 2]; pair[i] = 0; }
        if constexpr (SET == 4) { // rows and columns are not made of pairs, so their discounts are added up directly
            double sum = 0; for (int i = 0; i < CARDS; i++) sum += pts[i]; if (s.last) return sum;
            uint32_t filled = ALL & ~q.showing(EMPTY);
            for (uint32_t m = q.faceUp(); m;) {
                int v = q[__builtin_ctz(m)]; uint32_t same = q.showing(v); m &= ~same; if (v < w.match_lo || v > w.match_hi || !(same & (same - 1))) continue;
                each(same, [&](int i) { pair[i] = bonus(same, filled, i, v); });
                for (int r = 0; r < ROWS; r++) sum -= rowOf(same, filled, r, v);
                for (int c = 0; c < COLS; c++) sum -= colOf(same, filled, c, v);
            }
            return sum;
        }
        if (!s.last) {
            uint32_t filled = ALL & ~q.showing(EMPTY), a = COL_SETS ? q.sameAs<1>() & ONE_BELOW : 0, b = COL_SETS ? q.sameAs<2>() & TWO_BELOW : 0, c = ROW_SETS ? q.sameAs<ROWS>() : 0, d = ROW_SETS ? q.sameAs<2 * ROWS>() : 0;
            for (uint32_t m = (a | a << 1 | b | b << 2 | c | c << ROWS | d | d << 2 * ROWS) & q.faceUp(); m;) { // one card value at a time
                int v = q[__builtin_ctz(m)]; uint32_t same = q.showing(v); each(same & m, [&](int i) { pair[i] = bonus(same, filled, i, v); }); m &= ~same;
            }
        }
        double sum = 0; for (int i = 0; i < USED; i++) sum += pts[i] - .5 * pair[i]; return sum;
    }
    double settle(View q) const { // score once every set is gone, sliding the better way each time
        int line = q.findSet(); if (line < 0) { Slots a, b; return whole(q, a, b); }
        View o = q; removeAndSlide(q, line, false); removeAndSlide(o, line, true); return memcmp(&q, &o, sizeof q) ? std::min(settle(q), settle(o)) : settle(q);
    }
    // of putting v on slot i, which has the bonus `old` now; `same` and `filled` as for bonus()
    double change(const View& q, double now, int i, int v, bool completes, uint32_t same, uint32_t filled, double old) const {
        if (completes) { View n = q; n[i] = v; return settle(n) - now; }
        return v - ptsOf[q[i] + 2] - bonus(same, filled, i, v) + old;
    }
    bool outOk(double total) const { return total <= s.outLimit && !s.stuckHigh && (total <= 0 || total < s.rival - w.out_lead); }
    bool closing() const { return s.hiddenN == 1 && !s.last; } // covering your last hidden card ends the round
    bool mayCover(int i, int v) const { return !closing() || s.look[i] != HIDDEN || outOk(s.points + (completing(s.look.showing(v)) >> i & 1 ? -(SET - 1) * v : v)); }

    void look_at(const Game& g) { // the cheap part: everything but the table of swaps. Keeps the table if nothing it uses has changed.
        const Board& b = g.mine(); Seen n; memset((void*)&n, 0, sizeof n); n.look = b.see; n.hiddenN = b.hidden; n.points = b.points; n.last = g.ender >= 0; int fewest = 99; n.rival = NEVER;
        for (int p = 0; p < g.players; p++) if (p != g.turn) {
            const Board& o = g.board[p]; int high = 0; if (w.out_dump > 0) for (int8_t v : o.see.v) if (v < HIDDEN) high = std::max(high, (int)v);
            fewest = std::min(fewest, o.hidden); n.rival = std::min(n.rival, o.points + MEAN * o.hidden - w.out_dump * high);
        }
        if (w.out_high < 12) for (int8_t v : n.look.v) n.stuckHigh |= v < HIDDEN && v > w.out_high;
        n.outLimit = w.out_points; double f = !n.hiddenN ? 0 : w.fade > 0 ? std::min(1., std::min(fewest, n.hiddenN + 3) / w.fade) : 1;
        n.hid = n.last ? MEAN : n.hiddenN > w.switch_at ? w.hidden_early : w.hidden_late; n.touching = w.touching * f; n.split = w.split * f;
        n.rowMore = w.row_extra * f; n.colMore = w.col_extra * f; n.high = n.hiddenN > CARDS / 2 ? w.high_early : 0; n.swapMin = n.last ? 0 : w.second_gain;
        if (!n.last) {
            for (int v = -2; v < 3; v++) n.leave[v + 2] = (3 - v) * w.deny_low;
            if (w.deny_match > 0) { const View& nb = g.board[(g.turn + 1) % g.players].see; uint32_t there = ALL & ~nb.showing(EMPTY);
                for (int v = 1; v < HIDDEN - 7; v++) if (completing(nb.showing(v)) & there) n.leave[v + 2] = std::max(n.leave[v + 2], w.deny_match); }
        }
        if (!memcmp(&n, &s, sizeof n)) return;
        memcpy((void*)&s, &n, sizeof n); ready = false; fillShare(); secondCover = s.last ? 0 : w.second_cover;
        for (int v = 0; v < VALUES; v++) { ptsOf[v] = v - 2; costOf[v] = s.leave[v]; }
        ptsOf[HIDDEN + 2] = s.hid; ptsOf[EMPTY + 2] = 0; costOf[HIDDEN + 2] = closing() ? NEVER * 10 : secondCover; costOf[EMPTY + 2] = NEVER * 10;
        if (uint32_t filled = ALL & ~s.look.showing(EMPTY); filled != roomFor) { roomFor = filled; for (int i = 0; i < CARDS; i++) room[i] = roomAt(filled, i); }
        total = whole(s.look, pts, pair); for (int i = 0; i < USED; i++) cost[i] = costOf[s.look[i] + 2];
    }
    // change in score from putting card v on one slot, or on every slot
    double putOne(int i, int v) const { uint32_t m = s.look.showing(v); return near(m) >> i & 1 ? change(s.look, total, i, v, completing(m) >> i & 1, m, ALL & ~s.look.showing(EMPTY), pair[i]) : v + (pair[i] - pts[i]); }
    void read(const Game& g) { // the table of all swaps
        look_at(g); if (ready) return;
        ready = true; const View& look = s.look; uint32_t there = ALL & ~look.showing(EMPTY);
        for (int i = 0; i < CARDS; i++) { double off = pair[i] - pts[i]; for (int v = 0; v < VALUES; v++) put[i][v] = v - 2 + off; }
        for (int v = 0; v < VALUES; v++) if (uint32_t m = look.showing(v - 2)) { uint32_t c = completing(m); each(near(m) & there, [&](int i) { put[i][v] = change(look, total, i, v - 2, c >> i & 1, m, there, pair[i]); }); }
        if constexpr (SWAPS == 1) return; // nothing below is used
        for (int v = 0; v < VALUES; v++) { low1[v] = low2[v] = NEVER; lowAt[v] = -1; }
        each(there, [&](int i) {
            Values x; bool final = closing() && look[i] == HIDDEN; double extra = final ? secondCover : cost[i];
            for (int v = 0; v < VALUES; v++) x[v] = put[i][v] + extra;
            if (final) for (int v = 0; v < VALUES; v++) if (!mayCover(i, v - 2)) x[v] = NEVER;
            for (int v = 0; v < VALUES; v++) { // keep the two lowest
                double a = low1[v], b = low2[v], y = x[v]; bool first = y < a;
                low2[v] = first ? a : y < b ? y : b; low1[v] = first ? y : a; lowAt[v] = first ? i : lowAt[v];
            }
        });
    }
    double use(int i, int v) const { if constexpr (SWAPS == 1) return s.leave[v + 2]; double x = i == lowAt[v + 2] ? low2[v + 2] : low1[v + 2]; return x < s.leave[v + 2] - s.swapMin ? x : s.leave[v + 2]; } // card v, just out of slot i
    // the same, but looking at the board as it will be after v went on slot i
    double exactly(int i, int v) const {
        View q = s.look; int out = q[i]; q[i] = v; uint32_t mine = s.look.showing(v);
        if constexpr (SWAPS == 1) return put[i][v + 2] + s.leave[out + 2]; // what comes out is discarded
        if (completing(mine) >> i & 1) { // take the better slide of the first set, then place the card that came out
            double lo = NEVER; int line = q.findSet(); View o[2] = {q, q}; for (int k = 0; k < 2; k++) { removeAndSlide(o[k], line, k); if (o[k].findSet() >= 0) return put[i][v + 2] + use(i, out); }
            for (int k = 0; k < 2; k++) if (!k || memcmp(&o[0], &o[1], sizeof q)) {
                Slots p, b, c; double now = whole(o[k], p, b); for (int j = 0; j < USED; j++) c[j] = costOf[o[k][j] + 2];
                lo = std::min(lo, after(o[k], now, -1, out, p, b, c, 0) - total);
            }
            return lo;
        }
        // only cards near slot i that equal the old or the new card there can have a different bonus now
        return after(q, total + put[i][v + 2], i, out, pts, pair, cost, near(1u << i) & (mine | s.look.showing(out))) - total;
    }
    // score after the best use of `card` on board q. pts, pair and cost describe q, except at the slots in `stale`
    double after(const View& q, double now, int from, int card, const double* pts, const double* pair, const double* cost, uint32_t stale) const {
        Slots x; for (int j = 0; j < USED; j++) x[j] = card - pts[j] + pair[j] + cost[j];
        uint32_t m = q.showing(card), c = completing(m), filled = ALL & ~q.showing(EMPTY);
        each((near(m) | stale) & filled, [&](int j) { if (cost[j] < NEVER && j != from) x[j] = change(q, now, j, card, c >> j & 1, m, filled, stale >> j & 1 ? bonus(q, j, q[j]) : pair[j]) + cost[j]; });
        if (from >= 0) x[from] = NEVER;
        double keep = s.leave[card + 2], lo[4]; for (double& l : lo) l = keep;
        for (int j = 0; j < USED; j += 4) for (int k = 0; k < 4; k++) lo[k] = x[j + k] < lo[k] ? x[j + k] : lo[k];
        double e = std::min(std::min(lo[0], lo[1]), std::min(lo[2], lo[3])); return now + (e < keep - s.swapMin ? e : keep);
    }
    double coverValue(int i, int v) const { // average over what could be underneath, putting it back if that is better
        Values t; double here = put[i][v + 2], back = s.leave[v + 2], e = 0;
        if constexpr (SWAPS == 1) for (int x = 0; x < VALUES; x++) t[x] = COUNT[x] / double(DECK) * (here + s.leave[x]);
        else for (int x = 0; x < VALUES; x++) { double u = lowAt[x] == i ? low2[x] : low1[x], l = s.leave[x]; u = u < l - s.swapMin ? u : l; double a = here + u, b = put[i][x] + back; t[x] = COUNT[x] / double(DECK) * (b < a ? b : a); }
        for (double x : t) e += x;
        return closing() ? e - w.out_push : e;
    }
    double eager(int i) const { // tie-break between hidden cards
        int up = 0, line = 0; for (int k = 0; k < NEAR.n[i]; k++) { bool f = s.look[NEAR.p[i][k].other] < HIDDEN; line += f; up += f && NEAR.p[i][k].touching; }
        int row = i % ROWS, col = i / ROWS;
        switch ((int)w.cover_right) { case 1: return col; case 2: return up + .01 * col; case 3: return -up + .01 * col; case 4: return col + .1 * row; case 5: return -row + .01 * col; case 6: return row + .01 * col; case 7: return line + .01 * col; } return 0;
    }
    double plan(int v, int& at) { // best first slot for card v, looking ahead to the second swap
        const View& look = s.look; double lo = NEVER; at = -1;
        for (int i = 0; i < CARDS; i++) {
            if (look[i] == EMPTY || look[i] == v || !mayCover(i, v)) continue;
            double e = look[i] == HIDDEN ? coverValue(i, v) - (w.cover_right > 0 ? 1e-4 * eager(i) : 0) : exactly(i, v); if (noise > 0) e += noise * (dice.below(2001) / 1000. - 1) * 1.732;
            if (e < lo) { lo = e; at = i; }
        }
        return lo;
    }
    // Discarding card v and turning up a hidden card instead: MEAN for what that card counts as now. Which one: where a match is likeliest.
    double flip(int v, int& slot, bool must) const { // slot: -1 if that could end the round when it should not (unless it must)
        slot = -1; if (closing() && !must && !outOk(s.points + MEAN)) return NEVER;
        double lo = NEVER; each(s.look.showing(HIDDEN), [&](int i) { double e = 0; for (int x = 0; x < VALUES; x++) e += COUNT[x] * put[i][x]; if (e < lo - 1e-9) { lo = e; slot = i; } });
        return MEAN - s.hid + s.leave[v + 2] - (closing() ? w.out_push : 0);
    }
    double drawn(int v, int& at) { // the best that can be done with a drawn card, passing aside; `at` as for Player::place
        double e = plan(v, at); int k;
        if constexpr (FLIPS_ON_DISCARD) if (double f = flip(v, k, false); k >= 0 && f < e) { e = f; at = flipping(k); }
        if constexpr (!PASS) {
            if (uint32_t m = s.look.showing(v); m && s.leave[v + 2] < e) { e = s.leave[v + 2]; at = __builtin_ctz(m); } // on an equal card: as good as a pass
            if (at == -1) { // only the last hidden card is left to use, wanted or not
                int i = __builtin_ctz(s.look.showing(HIDDEN)); e = coverValue(i, v); at = i;
                if constexpr (FLIPS_ON_DISCARD) if (double f = flip(v, k, true); f < e) { e = f; at = flipping(k); }
            }
        }
        return e;
    }
    bool matches(const View& q, int v) const { return v >= w.match_lo && v <= w.match_hi && q.showing(v); }
public:
    explicit Planner(const Params& p, double misjudge = 0) : w(p), noise(misjudge) {} // misjudge: human error, in points
    int options(const Game& g, int v, int* slots, int most) { // promising first slots, best first, for players that look deeper (search.h)
        read(g); const View& look = s.look; double got[CARDS]; int n = 0;
        for (int i = 0; i < CARDS; i++) {
            if (look[i] == EMPTY || look[i] == v || !mayCover(i, v)) continue;
            double e = look[i] == HIDDEN ? coverValue(i, v) - (w.cover_right > 0 ? 1e-4 * eager(i) : 0) : exactly(i, v);
            int k = n++; for (; k && got[k - 1] > e; k--) { got[k] = got[k - 1]; slots[k] = slots[k - 1]; } got[k] = e; slots[k] = i;
        }
        return std::min(n, most);
    }
    // for players that look deeper (roll.h): every first slot with the planner's own estimate, best first; the last hidden card is always listed
    int optionsE(const Game& g, int v, int* slots, double* got) {
        read(g); const View& look = s.look; int n = 0;
        for (int i = 0; i < CARDS; i++) {
            if (look[i] == EMPTY || look[i] == v) continue;
            double e = look[i] == HIDDEN ? coverValue(i, v) - (w.cover_right > 0 ? 1e-4 * eager(i) : 0) : exactly(i, v); if (!mayCover(i, v)) e += 50;
            int k = n++; for (; k && got[k - 1] > e; k--) { got[k] = got[k - 1]; slots[k] = slots[k - 1]; } got[k] = e; slots[k] = i;
        }
        return n;
    }
    int secondsE(const Game& g, int v, int from, int* slots, double* got) { // the same for the card that came out; -1 discards it
        look_at(g); int n = 0; auto ins = [&](int slot, double e) { int k = n++; for (; k && got[k - 1] > e; k--) { got[k] = got[k - 1]; slots[k] = slots[k - 1]; } got[k] = e; slots[k] = slot; };
        ins(-1, s.leave[v + 2]); if (from >= 0) ins(from, putOne(from, v) + s.leave[s.look[from] + 2]);
        for (int i = 0; i < CARDS; i++) if (i != from && s.look[i] != EMPTY && s.look[i] != v) ins(i, putOne(i, v) + (s.look[i] == HIDDEN ? secondCover : cost[i]) + (mayCover(i, v) ? 0 : 50));
        return n;
    }
    bool consistent(const Game& g, int i, int v, bool set) { // for ./skyjo test: is the quick score of putting v on slot i right?
        read(g); View q = s.look; q[i] = v; Slots a, b; double full = set ? settle(q) : whole(q, a, b);
        return set == (completing(s.look.showing(v)) >> i & 1) && std::abs(total + put[i][v + 2] - full) < 1e-6 && std::abs(putOne(i, v) - put[i][v + 2]) < 1e-6;
    }
    int flipSlot(const Game& g, int v) { read(g); int k; flip(v, k, true); return k; } // the hidden card it would turn up
    int take(const Game& g) override {
        int v = g.top(), at, any; bool last = g.ender >= 0, late = !last && g.mine().hidden <= w.take_late; if (!last && !late && v > w.take_max && !matches(g.mine().see, v)) return -1;
        read(g);
        double e = plan(v, at), need = -w.take_gain;
        if (late) { double draw = -w.take_edge; for (int x = 0; x < VALUES; x++) { double d = drawn(x - 2, any); draw += COUNT[x] / double(DECK) * (!PASS || (any != -1 && d <= s.leave[x] + w.pass_cost) ? d : s.leave[x]); } need = v > w.take_max && !matches(s.look, v) ? draw : std::max(need, draw); }
        if (last) { need = 0; for (int x = 0; x < VALUES; x++) { double y = drawn(x - 2, any); need += COUNT[x] / double(DECK) * (PASS ? std::min(0., y) : y); } } // what drawing is worth
        return at >= 0 && e <= need ? at : -1;
    }
    int place(const Game& g, int v) override { read(g); int at; double e = drawn(v, at); return !PASS || (at != -1 && e <= s.leave[v + 2] + w.pass_cost) ? at : -1; }
    int second(const Game& g, int v, int from) override {
        look_at(g); double pass = s.leave[v + 2] - 1e-9, lo = pass - s.swapMin; int at = -1; // only card v matters here, so no table
        double back = from < 0 ? NEVER : putOne(from, v) + s.leave[s.look[from] + 2]; // putting it straight back is always allowed
        for (int i = 0; i < CARDS; i++) if (i != from && s.look[i] != EMPTY && mayCover(i, v)) { double e = putOne(i, v) + (s.look[i] == HIDDEN ? secondCover : cost[i]); if (e < lo) { lo = e; at = i; } }
        return back < pass && (at < 0 || back <= lo) ? from : at;
    }
    bool downFirst(const Game& g, const View& leftDown, const View& downLeft) override { if (w.slide_rule > 0) return w.slide_rule == 2; look_at(g); return settle(downLeft) < settle(leftDown); }
};
