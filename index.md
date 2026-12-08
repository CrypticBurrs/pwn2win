---
layout: null
---
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Team up, crack challenges, find coins, and explore puzzles at pwn2win.com.">
<title>pwn2win.com</title>
<style>
:root { color-scheme: dark; font-family: ui-sans-serif, system-ui, sans-serif; color: #e5e9e6; background: #0c100f; }
* { box-sizing: border-box; }
body { margin: 0; background: radial-gradient(ellipse at top left, #223022 0, transparent 55%); }
a { color: #c2ed8b; text-underline-offset: .2em; }
a:hover { color: #fff; }
a:focus-visible, summary:focus-visible { outline: 3px solid #c2ed8b; outline-offset: 5px; border-radius: 3px; }
.shell { max-inline-size: 1040px; margin-inline: auto; padding: 40px 24px 60px; }
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; margin-block-end: 40px; }
h1 { font-family: ui-monospace, monospace; font-size: clamp(1.6rem, 5vw, 2.3rem); letter-spacing: -.06em; margin: 0; color: #c2ed8b; }
header a { font-size: .85rem; border: 1px solid #46533f; padding: 10px 16px; border-radius: 24px; text-decoration: none; }
.intro { margin-block-end: 28px; }
.eyebrow { color: #a1b096; text-transform: uppercase; letter-spacing: .15em; font: .7rem ui-monospace, monospace; }
.intro h2 { font-size: clamp(1.8rem, 5vw, 2.7rem); letter-spacing: -.04em; margin: 8px 0; }
.intro p { color: #aab6ab; line-height: 1.6; }
.menu { display: grid; gap: 14px; }
.entry { display: grid; grid-template-columns: clamp(74px, 16vw, 156px) minmax(0, 1fr); column-gap: clamp(16px, 3vw, 32px); padding: clamp(16px, 3vw, 28px); border: 1px solid #334033; border-radius: 18px; background: #151c17; align-items: center; }
.entry > img { grid-column: 1; grid-row: 1 / 3; inline-size: 100%; block-size: auto; aspect-ratio: 1; object-fit: contain; display: block; border-radius: 10px; }
.entry h2 { grid-column: 2; align-self: end; margin: 0; font-size: clamp(1.1rem, 3vw, 1.5rem); line-height: 1.25; letter-spacing: -.025em; }
.entry h2 a { text-decoration: none; }
.entry > p { grid-column: 2; align-self: start; margin: 8px 0 0; color: #aab6ab; line-height: 1.5; font-size: .95rem; }
.event { border-color: #63784c; background: linear-gradient(120deg, #1e2b1d, #151c17); }
.event > img { aspect-ratio: 1121 / 1374; }
details { grid-column: 1 / -1; border-block-start: 1px solid #3b4935; margin-block-start: 24px; padding-block-start: 16px; }
summary { cursor: pointer; color: #c2ed8b; font-weight: 650; padding-block: 8px; }
.instructions { color: #ced7cd; line-height: 1.75; font-size: .95rem; }
.instructions ul { padding-inline-start: 22px; }
.instructions li + li { margin-block-start: 12px; }
footer { margin-block-start: 28px; font: .75rem ui-monospace, monospace; color: #95a48f; }
@media (max-width: 480px) { .shell { padding: 24px 16px 40px; } header { margin-block-end: 28px; } .entry > p { font-size: .85rem; } }
</style>
</head>
<body>
<div class="shell">
<header><h1>./ pwn2win.com</h1><a href="https://github.com/CrypticBurrs/pwn2win">View on GitHub</a></header>
<main>
<div class="intro"><span class="eyebrow">Choose your challenge</span><h2>Curiosity pays off.</h2><p>Team up. Follow the clues. See what you can crack.</p></div>
<div class="menu">
<article class="entry event">
<img src="strike.png" alt="Strike game night artwork" width="1121" height="1374" fetchpriority="high">
<h2>Keep Talking and Nobody Explodes</h2>
<p>One defuser. A team of experts. Keep talking.</p>
<details open><summary>How to join and play</summary><div class="instructions"><p>Join your team's voice call. The host runs the licensed game on their PC and names one defuser per round.</p>
<ul><li><strong>Host:</strong> Launch the game in Steam. Press Shift+Tab, open Remote Play Together, choose <strong>Invite Anyone</strong>, and send the guest link privately to the designated defuser. In the session controls, enable mouse input for that player. Keep screen sharing off in the group call.</li><li><strong>Defuser:</strong> If you have no Steam account, install the free <a href="https://store.steampowered.com/remoteplay#anywhere">Steam Link app</a>, then open the host's private link on that device. You can join as a guest without buying the game. Use the mouse to start the first mission, inspect the bomb, and describe what you see. Keep the game screen private.</li><li><strong>Experts:</strong> Open the <a href="https://www.bombmanual.com/">official Bomb Defusal Manual</a>. You only need a browser and the voice call. Select the manual version that matches the game and talk the defuser through the puzzles.</li></ul>
<p>To switch defusers, the host disconnects the previous player from Remote Play Together and invites the next one. Experts stay on the same call.</p>
<p><a href="https://store.steampowered.com/remoteplay">Steam Remote Play Together instructions</a></p></div></details>
</article>
<article class="entry">
<img src="assets/challenges.jpeg" alt="SEC KC cake from the challenges repository" width="640" height="480">
<h2><a href="https://github.com/CrypticBurrs/challenges">Looking for challenges?</a></h2><p>Explore the challenge archive and put your skills to work.</p>
</article>
<article class="entry">
<img src="assets/coins.jpeg" alt="23 Coins artwork" width="1407" height="2048" loading="lazy">
<h2><a href="https://github.com/NoDataFound/23Coins">Looking for coins?</a></h2><p>Follow the clues. Solve the coins. Earn your place.</p>
</article>
<article class="entry">
<img src="assets/puzzles.jpeg" alt="23isreal GitHub profile artwork" width="200" height="200" loading="lazy">
<h2><a href="https://github.com/23isreal">Looking for puzzles?</a></h2><p>Start with 23isreal. Find the next piece.</p>
</article>
<article class="entry">
<img src="https://hakc.codes/assets/pin-static-r1.png?v=1" alt="hakc.codes pin" width="160" height="160" loading="lazy">
<h2><a href="https://hakc.codes/">Looking for hakc.codes?</a></h2><p>Enter hakc.codes and see what's waiting.</p>
</article>
</div>
</main>
<footer>pwn2win.com / stay curious</footer>
</div>
</body>
</html>
