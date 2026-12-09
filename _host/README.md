# Event host on HAKC23DEV

Launch the licensed game in Steam. In the interactive Windows account, run `Start-Defuser.ps1` to start the gateway or rotate the private link. The link is in `%LOCALAPPDATA%\HAKC\Defuser\invite.txt`. Running the launcher from the checked-out source installs the helper files in that directory. It needs Node, npm, Windows .NET Framework and the pinned Windows FFmpeg build. The live gateway listens on Windows loopback port 41983.

In the haKC.dev menu, copy the Pwn2win invitation and share it privately with the chosen defuser. The clipboard includes the link and the current six-digit code. The defuser enters any valid handle and that code, then chooses **Join with sound**. Claiming the seat consumes the code. Leaving or timing out generates a fresh code for the next player. Copy the invitation again for each turn. Experts use the public homepage and team voice call. One browser holds the seat at a time. **Leave seat** releases control and restores the original display resolution. Relaunch the gateway with `-KeepInvite` for a deployment that should preserve an existing private link.

## Public connection

The browser page is hosted on GitHub Pages. The dedicated Cloudflare connector on HAKC23DEV forwards HTTPS and WebSocket traffic to the gateway over loopback. The defuser needs an ordinary browser with H.264/AAC Media Source support. Private invite keys remain in the URL fragment until the page puts them in per-tab storage. The gateway authenticates the video, audio and control connections.

The event uses a Cloudflare Quick Tunnel. Its public hostname can change when the connector restarts. The systemd user service `pwn2win-event-ingress.service` runs `publish-endpoint.py` after connector startup to update only `defuse/endpoint.json` on the Pages branch. The host needs its existing GitHub write access for that update. After Pages deploys it, the same private link reaches the new connector. A named production tunnel can replace this event connector once a DNS route is provisioned.
