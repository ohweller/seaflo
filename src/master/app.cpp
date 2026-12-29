// app.cpp - the late-round look-ahead for the browser. The page passes only what everyone can see.
#include <cstdio>
#include <cmath>
#undef fprintf
#define fprintf(...) ((void)0)
#include "roll.h"
#define OUT(n) extern "C" __attribute__((export_name(#n)))
static int8_t in[512]; static Params table() { Params p; p.hidden_early=15;p.hidden_late=6;p.switch_at=8;p.touching=.35;p.split=.2;p.fade=0;p.take_gain=5;p.take_max=1;p.second_cover=1;p.pass_cost=0;p.deny_match=4;p.out_points=20;p.out_lead=5;p.out_dump=1;p.take_late=2;p.take_edge=1;p.cover_right=1; return p; }
static Params quick() { Params p = table(); p.take_late = 0; return p; }
static Roll* bot; static Game g;
OUT(buffer) int8_t* buffer() { return in; }
OUT(sims) int sims() { return bot ? (int)bot->sims : 0; }
// in: 24 cards for each player, then the discard pile from the bottom. kind 0: take the discard? 1: where does the drawn card go? 2: and the one that came out?
OUT(decide) int decide(int kind, int players, int turn, int pile, int deck, int ender, int left, int turns, int card, int from, int budget, unsigned seed) {
    if (!bot) { RollCfg c; c.late = 4; c.most = 4; c.z = 1; bot = new Roll(table(), quick(), {quick()}, c, 1); }
    memset((void*)&g, 0, sizeof g); g.players = players; g.turn = turn; g.ender = ender; g.left = left; g.turns = turns; g.pileN = pile; g.deckN = deck;
    for (int p = 0; p < players; p++) { Board& b = g.board[p]; for (int i = 0; i < SLOTS; i++) { int v = in[p * 24 + i]; b.see[i] = v; b.card[i] = v < HIDDEN ? v : 0; if (v == HIDDEN) b.hidden++; else if (v < HIDDEN) b.points += v; } g.sn[p] = deck / players + (p < deck % players); }
    memcpy(g.pile, in + players * 24, pile); bot->c.budget = budget; bot->r = Rng(seed);
    return kind == 0 ? bot->take(g) : kind == 1 ? bot->place(g, card) : bot->second(g, card, from);
}
