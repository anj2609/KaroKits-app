# Decision Log

Append-only audit trail of decisions made in autonomous mode.

## 2026-11-11T13:38:07Z — ad-integration-specialist

**Decision point:** hoop sponsor plate
**Options considered:** backboard-512x128-above-board | hoop_sign-512x128-under-net
**Chosen:** hoop_sign 512x128 drawn 200x50 at (hx, ry+130)
**Reason:** Edge-on board cannot carry art; a plate above the board would run under the HUD for high hoops (ry-150 can reach hud_bottom+20) without changing placement rules; under the net it stays in the eye line, clear of rim/net/board and of the resting ball
**Category:** design

## 2026-11-11T13:38:07Z — ad-integration-specialist

**Decision point:** court_logo display
**Options considered:** 720x180 | 640x160
**Chosen:** 640x160 at (360, floor_y+92)
**Reason:** Leaves room for the chalk frame drawn outside the slot (house 3.5) and 28 px clear of the screen bottom / gesture bar; still 4:1
**Category:** design

## 2026-11-11T13:38:08Z — ad-integration-specialist

**Decision point:** sprite keys
**Options considered:** mural|mural_wall, backdrop|court_bg
**Chosen:** mural_wall, court_bg
**Reason:** One key per sprite; descriptive names for advertisers
**Category:** design

## 2026-11-11T13:38:08Z — ad-integration-specialist

**Decision point:** ball ring radius
**Options considered:** ball_r+5 | ceil(ball_r*sqrt2)+2
**Chosen:** ceil(ball_r*sqrt2)+2 (44 px)
**Reason:** ball_r+5 (35 px) is inside the corners of a 60x60 square ad (42.4 px); ring must enclose them
**Category:** design

## 2026-11-11T13:38:09Z — ad-integration-specialist

**Decision point:** court_bg fit
**Options considered:** stretch to 720xH | cover-crop | 720x1280 bottom-aligned
**Chosen:** 720x1280 bottom-aligned, asphalt above
**Reason:** Keeps the ad's 9:16 shape with no crop or stretch on 9:20 phones
**Category:** design
