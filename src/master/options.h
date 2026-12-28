// options.h - every house rule that can be switched, in one place. The defaults are our house game.
//
// Change them here, or from the command line without editing anything:
//     make RULES="ROWS=3 COLS=4 MATCH_ROWS=0"
//     make official                             the boxed game
// Impossible combinations stop the build with a message. The numbers in strategies.txt were tuned for the
// defaults, so train again (./skyjo train all) before trusting advice for other rules.
#pragma once

#ifndef RULE_ROWS
#define RULE_ROWS 4             // cards from top to bottom (2-4)
#endif
#ifndef RULE_COLS
#define RULE_COLS 6             // cards from left to right (2-6)
#endif
#ifndef RULE_SET
#define RULE_SET 3              // how many equal cards touching in a line are removed (3 or 4)
#endif
#ifndef RULE_MATCH_ROWS
#define RULE_MATCH_ROWS 1       // 1: sets may lie in a row
#endif
#ifndef RULE_MATCH_COLS
#define RULE_MATCH_COLS 1       // 1: sets may lie in a column
#endif
#ifndef RULE_SLIDE
#define RULE_SLIDE 1            // after a set goes: 0 leaves the holes, 1 slides the rest left and down (the owner picks which first)
#endif
#ifndef RULE_WHOLE_COLUMN
#define RULE_WHOLE_COLUMN 0     // 1: a set in a column takes that column off the table and the columns to its right close up, even with
#endif                          //    SLIDE=0. Needs SET == ROWS. With SLIDE=1 the slide does this anyway; without row sets it never changes a score
#ifndef RULE_START_FLIPS
#define RULE_START_FLIPS RULE_ROWS // cards turned up at the start (0-6): one per row in different columns, then a second one per row, and so on
#endif
#ifndef RULE_SWAPS
#define RULE_SWAPS 2            // swaps in a turn: 2 lets the card that came out replace another or go back; 1 discards it
#endif
#ifndef RULE_PASS
#define RULE_PASS 1             // 1: a drawn card may be discarded with no change. 0: it must be placed (or see the next line)
#endif
#ifndef RULE_FLIPS_ON_DISCARD
#define RULE_FLIPS_ON_DISCARD 0 // 1: a drawn card may be discarded by turning up one hidden card instead (with PASS=0, that is the only way)
#endif
#ifndef RULE_DECK_SCALE
#define RULE_DECK_SCALE 1       // how many 150-card decks are shuffled together (1-4)
#endif
#ifndef RULE_MAX_PLAYERS
#define RULE_MAX_PLAYERS 5      // the most players at a table (2-8); a full table must leave cards to draw
#endif

constexpr int ROWS = RULE_ROWS, COLS = RULE_COLS, CARDS = ROWS * COLS, SET = RULE_SET, START_FLIPS = RULE_START_FLIPS, SWAPS = RULE_SWAPS;
constexpr int DECK_SCALE = RULE_DECK_SCALE, DECK = 150 * DECK_SCALE, MAX_PLAYERS = RULE_MAX_PLAYERS;
constexpr bool SLIDE = RULE_SLIDE, WHOLE_COLUMN = RULE_WHOLE_COLUMN, PASS = RULE_PASS, FLIPS_ON_DISCARD = RULE_FLIPS_ON_DISCARD;
constexpr bool ROW_SETS = RULE_MATCH_ROWS && COLS >= SET, COL_SETS = RULE_MATCH_COLS && ROWS >= SET; // allowed, and there is room for one

#define SWITCH(name) static_assert(RULE_##name == 0 || RULE_##name == 1, #name " must be 0 or 1")
SWITCH(MATCH_ROWS); SWITCH(MATCH_COLS); SWITCH(SLIDE); SWITCH(WHOLE_COLUMN); SWITCH(PASS); SWITCH(FLIPS_ON_DISCARD);
#undef SWITCH
static_assert(ROWS >= 2 && ROWS <= 4, "ROWS must be 2 to 4");
static_assert(COLS >= 2 && COLS <= 6, "COLS must be 2 to 6");
static_assert(SET == 3 || SET == 4, "SET must be 3 or 4");
static_assert(SWAPS == 1 || SWAPS == 2, "SWAPS must be 1 or 2");
static_assert(START_FLIPS >= 0 && START_FLIPS <= 6 && START_FLIPS < CARDS, "START_FLIPS must be 0 to 6, and leave a hidden card");
static_assert(!WHOLE_COLUMN || (SET == ROWS && COL_SETS), "WHOLE_COLUMN needs SET == ROWS and MATCH_COLS=1");
static_assert(DECK_SCALE >= 1 && DECK_SCALE <= 4, "DECK_SCALE must be 1 to 4");
static_assert(MAX_PLAYERS >= 2 && MAX_PLAYERS <= 8, "MAX_PLAYERS must be 2 to 8");
static_assert(MAX_PLAYERS * CARDS + 2 <= DECK, "not enough cards for a full table: raise DECK_SCALE or lower MAX_PLAYERS");
