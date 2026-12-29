# SeaFlo bot re-analysis - running notes (work in /tmp/fable only)

## Baselines measured here
- Expert vs 2 Experts, 6000 single rounds: ahead -0.21 +-0.40 (noise floor), score 16.0, out 32%. Planner: ~2700 3p rounds/s/core (0.37 ms a round, ~7 us a turn).
- s3.net (tr duel, 300 games 3p): wins 50.7% +-5.7, ahead +3.14 +-0.82 a round, out 44%.
- Coordinator's earlier Searcher (60 futures, top-3 first slots only, overrule at 2 SE): +1.9 +-1.3 a round vs Experts 3p.

## Plan
1. new/roll.h: rollout player. Unseen cards re-dealt from PUBLIC counts only (leak-proof by construction), common random
   numbers across options, sequential halving, planner plays out the round. Searches take/draw, first card, second card, last turn.
2. new/fb.cpp: harness (rounds / games to 100 / leak test / win-model fit). Seats by spec string.
3. Win model: P(win) ~ softmax(-total/tau(highest total, players)), tau fitted from 4000 mixed planner games per table size (win.txt).

## Finding 1 (17:58): the game is chaotic - paired rollouts barely help
- First full rollout player (100 futures a decision, halving, all phases): -7.1 +-2.1 a round vs Experts. Not a bug: noise.
- `fb study` (3p, 200 futures/option): SD of a PAIRED difference between two options on the same imagined deal is 15-19 points
  with 5+ hidden cards (as big as unpaired: single-round SD ~14 => sqrt2*13), 9 with 1-4 hidden. Almost all of it is my own score.
  Same deal, same draws, one different first move -> my own final score ranges from -1 to -62: sets, end timing and doubling amplify everything.
  => resolving a 0.5-point difference needs ~1300 futures per option. A phone can't; a value net trained on single outcomes can't either.
  => online search can only fix BIG mistakes, and those are late in the round (1-4 hidden): gain there ~+0.5/decision for take-or-draw,
     +0.27 for the second card; early/mid game shows no measurable gain (split-half estimate <= 0 within noise).

## Finding 2 (18:25): where the headroom is, and first working version
- study, late phase only (3p, positions with someone at <=3 hidden): first card +0.8..1.1 a decision (~+3..4 a round), second card +0.2..0.6 (~+1..3),
  take/draw ~0. Agrees with coordinator's regret3: headroom ~+5 a round, in first/second cards late. Paired SD there 7.5-10 (real spread of the effect, e.g. going out, not removable:
  synchronising every player's draws by turn number changed nothing: 9.5 -> 9.6).
- Rollouts only when someone has <=4 hidden (late=4), 200 futures, top-4 options, 600 rounds vs 2 Experts (seed 700000):
    overrule on any lead (z=0): +1.27 +-1.23;  overrule only if 1 SE better (z=1): +2.82 +-1.23, out 35%  (s3: +3.1 +-0.8)
- Rollout turn costs 25-45 us (late turns dearer: take_late evaluates all 15 draws), a late rollout 0.2-0.4 ms on this loaded box.
- Stand-in racers (flip fast via hidden_early/late up, out at 30-40 with lead 0-3, slips): racer1 20.2%, racer2 9.6%, racer3 (no slips) 26.1% vs 2 Experts (even 33.3);
  human2 (out 30 lead 2) 34.0 +-1.7. In this simulator racing does NOT beat Expert; the real-player report must rest on something the stand-ins miss.

## Finding 3 (18:45): hybrid = s3 net early + rollouts late. Same 600 deals (seed 700000), 3p vs 2 Experts, round margin:
    s3 alone                                   +2.98 +-1.39  (out 44%)  2.3 ms a turn
    rollouts late (planner otherwise)          +2.82 +-1.23  (out 35%)  ~110 ms a turn on a loaded box
    s3 early + rollouts when anyone <=4 hidden +4.28 +-1.27  (out 45%)  same cost
- Early stop at 2.5 SE changed nothing (rarely fires). Rollout policy with take_late=0 is 2.5-3x faster per future (13-15 us a turn vs 28-48): testing (fast=1).
- Racing stand-ins: every racing style tried LOSES to Experts in simulation (best: out<=30 ignoring lead -5: 28.2% of 3p games; even 33.3).

## Finding 4 (18:55)
- fast rollout policy (take_late=0 inside futures): hybrid +4.28 +-1.25 (same as slow), 56 ms a turn at load 5 (~230 futures a turn). B=120: +3.64 +-1.28.
- 2p, 800 rounds vs 1 Expert: planner + late rollouts +5.01 +-1.26 a round, goes out 54%. So 2p has large late-phase headroom; s3 just doesn't get it.
- Leak test (every decision asked twice, second time with all unseen cards and deck re-dealt, same sampling seed): 3p 1722 decisions, 2p 1270, 4p 249: 0 differ.
  (Deep::imagine in my copy now sorts the unseen cards before shuffling, so the net's going-out sampling is also independent of the true layout.)

## Finding 5 (19:10) - same tuning deals (seed 700000)
- 3p hybrid with 400 futures: +5.30 +-1.27 a round vs 2 Experts (200: +4.28, 120: +3.64; s3 alone +2.98). ~456 futures a turn.
- 2p (800 rounds vs 1 Expert): s3 alone +0.20 +-1.33 (own score 18.9, out 55%); planner+late rollouts +5.01 +-1.26 (own 14.5, out 54%); s3 early+late rollouts +5.42 +-1.26.
  => Q2: 2p is not short of headroom; s3 goes out as often but with a worse board. Its late/going-out judgement is the weak part, and rollouts replace exactly that.
- CHOSEN (before looking at fresh deals): roll:late=4,B=400,K=4,z=1,net=1,fast=1, round-margin objective.
- Final runs on fresh seeds 31000000+ (never used above) in chunks -> fin/*.txt, pooled by `python3 agg.py`.
- NOT done: win-probability objective (u=1 flag + win.txt exist, untested for lack of CPU), slide choice by search, distilling into a net.
