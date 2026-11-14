# Decision Log

Append-only audit trail of decisions made in autonomous mode.

## 2026-11-12T06:13:31Z — make-game

**Decision point:** ad-ring-geometry
**Options considered:** ring r95 around 160px sprite|ring r110 around 144px sprite
**Chosen:** ring r110 w12, sprite 144, hit r110, margin 135
**Reason:** a square ad at 160px has corners at 113px and would hide an r95 ring; quick path: orchestrator checks the ad table
**Category:** design

## 2026-11-12T06:13:31Z — make-game

**Decision point:** quick-path
**Options considered:** full|quick
**Chosen:** quick
**Reason:** request has quick:true
**Category:** process

## 2026-11-12T06:53:34Z — make-game

**Decision point:** tap-overlap
**Options considered:** highest id|nearest centre
**Chosen:** nearest centre, tie highest id
**Reason:** review: aiming at a golden behind a normal balloon popped the wrong one
**Category:** design
