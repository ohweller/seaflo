// tips.h - watches a strategy play and tallies its choices, as raw material for table tips.
#pragma once
#include "league.h"
#include <cstdio>

inline void tips(League& l, const Entry& e, int players, int n) {
    enum { SETS, PAIRS, COVER, SWAP, NONE, KINDS }; const char* kind[] = {"makes a set", "makes a pair", "covers hidden", "replaces shown", FLIPS_ON_DISCARD ? PASS ? "passes or turns one up" : "turns one up" : "passes"};
    static double drew[2][VALUES][KINDS], drewN[2][VALUES], took[2][VALUES], offered[2][VALUES], tookSet, tookPair, tookN, how[4], fate[4], outAt, outN, outWon, sets, inRow, spot[CARDS], pairsWere, pairsLost[2], slides, same; // [0]: more than half hidden
    Planner me(e.p); Table t(l, players); Player* at_[MAX_PLAYERS];
    auto pairs = [](const View& w, int i, int v) { for (int k = 0; k < NEAR.n[i]; k++) if (w[NEAR.p[i][k].other] == v) return true; return false; };
    auto makesSet = [](View w, int i, int v) { w[i] = v; for (int k = 0; k < LINES.count[i]; k++) if (w.isSet(LINES.through[i][k])) return true; return false; };
    for (int i = 0; i < n; i++) {
        Rng r(4400000 + i), pick(99000000ull + i); int m = i % players; t.seat(at_, me, m, pick); Game g; g.deal(players, i / players % players, r);
        while (!g.over) {
            if (g.turn != m || g.ender >= 0) { playTurn(g, *at_[g.turn], r); continue; }
            int half = g.mine().hidden <= CARDS / 2, top = g.top(), step = 0; View before = g.mine().see; bool drawn = false; offered[half][top + 2]++; bool covered = false; int inHand = 0;
            playTurn(g, me, r, [&](const char* ev, int v, int slot = -1, int = 0, bool was = false) {
                std::string x = ev; static View pre; static int preV; if (x == "swap1" || x == "swap2") { pre = g.board[m].see; preV = v; }
                if (x == "take") { took[half][v + 2]++; tookN++; step = 0; }
                else if (x == "draw") { drawn = true; inHand = v; drewN[half][v + 2]++; step = 1; }
                else if (x == "pass") drew[half][v + 2][NONE]++;
                else if (x == "flip") { drew[half][inHand + 2][NONE]++; step = 1; }
                else if (x == "swap1") {
                    int k = makesSet(before, slot, v) ? SETS : pairs(before, slot, v) ? PAIRS : was ? COVER : SWAP; covered = was;
                    if (drawn) drew[half][v + 2][k]++; else { tookSet += k == SETS; tookPair += k == PAIRS; } step = drawn ? 1 : 0; before = g.board[m].see;
                }
                else if (x == "swap2") { step = 2; if (covered) fate[0]++; }
                else if (x == "putback") { step = 2; if (covered) fate[1]++; }
                else if (x == "set") {
                    const int* q = LINES.slot[slot]; inRow += q[1] - q[0] == ROWS; for (int k = 0; k < SET; k++) spot[q[k]]++;
                    if (pre.findSet() == slot && preV == v) { // what each way of sliding does to the pairs still being built
                        auto count = [&](const View& w) { int c = 0; for (int a = 0; a < CARDS; a++) if (w[a] < HIDDEN && w[a] > 0) for (int k = 0; k < NEAR.n[a]; k++) { auto& e = NEAR.p[a][k]; bool room = (e.need1 >= 0 && w[e.need1] != EMPTY) || (e.need2 >= 0 && w[e.need2] != EMPTY); if (e.other > a && w[e.other] == w[a] && room) c++; } return c; };
                        View b = pre; for (int k = 0; k < SET; k++) b[q[k]] = HIDDEN; int c0 = count(b); int8_t f[CARDS]; View o[2] = {pre, pre}; for (int k = 0; k < 2; k++) removeAndSlide(o[k], slot, k, f);
                        int a = count(o[0]), d = count(o[1]); pairsWere += c0; pairsLost[0] += c0 - std::max(a, d); pairsLost[1] += c0 - std::min(a, d); slides++; same += !memcmp(&o[0], &o[1], sizeof(View));
                    }
                    how[step]++; sets++; step = 3; }
                else if (x == "discard" && covered) fate[3]++; // all covered turns
            });
            if (g.ender == m && !g.over) outN++;
        }
        if (g.ender == m) { outAt += g.raw[m]; bool lowest = true; for (int p = 0; p < players; p++) lowest &= p == m || g.raw[p] > g.raw[m]; outWon += lowest; } // not doubled is not the same: 0 or less never doubles
    }
    printf("%s at a %d-player table, %d rounds (before its last turn)\n", e.name.c_str(), players, n);
    for (int h = 0; h < 2; h++) {
        printf("\n%s\ncard | takes it from discard | when drawn: %s, %s, %s, %s, %s\n", h ? "HALF OR FEWER HIDDEN" : "MORE THAN HALF HIDDEN", kind[0], kind[1], kind[2], kind[3], kind[4]);
        for (int v = 0; v < VALUES; v++) { printf("%4d | %3.0f%% |", v - 2, 100 * took[h][v] / std::max(1., offered[h][v])); for (int k = 0; k < KINDS; k++) printf(" %3.0f%%", 100 * drew[h][v][k] / std::max(1., drewN[h][v])); puts(""); }
    }
    printf("\ndiscards taken: %.0f%% finished a set, %.0f%% made a pair\nsets per round: %.2f, finished by the discard %.0f%%, the drawn card %.0f%%, the second swap %.0f%%, sliding %.0f%%\n", 100 * tookSet / tookN, 100 * tookPair / tookN, sets / n, 100 * how[0] / sets, 100 * how[1] / sets, 100 * how[2] / sets, 100 * how[3] / sets);
    printf("sets in a row %.0f%%, in a column %.0f%% (by chance alone, lines are %.0f%% rows)\nboth slides give the same board %.0f%% of the time; pairs being built per removal: %.2f, lost with the better slide %.2f, with the worse %.2f\nwhere removed sets were (%% of all):\n", 100 * inRow / sets, 100 - 100 * inRow / sets, 100. * (ROW_SETS ? ROWS * (COLS - SET + 1) : 0) / std::max(1, LINES.n), 100 * same / slides, pairsWere / slides, pairsLost[0] / slides, pairsLost[1] / slides);
    for (int r = 0; r < ROWS; r++) { for (int c = 0; c < COLS; c++) printf(" %4.1f", 100 * spot[at(r, c)] / sets / SET); puts(""); }
    printf("after covering a hidden card, what came out: used elsewhere %.0f%%, put back %.0f%%, discarded %.0f%%\nwent out in %.0f%% of rounds, at %.1f points on average, and was lowest %.0f%% of those times\n", 100 * fate[0] / fate[3], 100 * fate[1] / fate[3], 100 * (1 - (fate[0] + fate[1]) / fate[3]), 100 * outN / n, outAt / outN, 100 * outWon / outN);
}
