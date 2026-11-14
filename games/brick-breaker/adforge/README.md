# AdForge sprites

`adforge-game.json` lists the sprites in this game that can carry an ad, with the game's own picture of each in
`sprites/` (exported from the `SPRITES` object in `www/index.html`). Zip this folder and upload it in AdForge
(Apps -> this game -> Upload the app), then choose the sprites. In the game hub, AdForge's library swaps a sprite's
picture for its ad when the game loads; `www/index.html` waits for `AdForge.ready()` before starting Phaser.
