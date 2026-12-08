# Event host on HAKC23DEV

Launch the licensed game in Steam. In the interactive Windows account, run `Start-Defuser.ps1` to start the gateway or rotate the private link. The link is in `%LOCALAPPDATA%\HAKC\Defuser\invite.txt`. Running the launcher from the checked-out source installs the helper files in that directory. It needs Node, npm, Windows .NET Framework and the pinned Windows FFmpeg build. The live gateway listens on Windows loopback port 41983.

Share the private link only with the chosen defuser. They open pwn2win.com, enter a handle, and request a seat code. Only the event owner receives the email. Give the code privately to the person named in the request. Entering it unlocks **Join with sound** for that browser. Codes expire after five minutes and work once. Experts use the public homepage and team voice call. One browser holds the seat at a time. **Leave seat** releases control and restores the original display resolution. Relaunch the gateway with `-KeepInvite` for a deployment that should preserve an existing private link.

## Public connection

The browser page is hosted on GitHub Pages. The dedicated Cloudflare connector on HAKC23DEV forwards HTTPS and WebSocket traffic to the gateway over loopback. The defuser needs an ordinary browser with H.264/AAC Media Source support. Private invite keys remain in the URL fragment until the page puts them in per-tab storage. The gateway authenticates the video, audio and control connections.

The event uses a Cloudflare Quick Tunnel. Its public hostname can change when the connector restarts. The systemd user service `pwn2win-event-ingress.service` runs `publish-endpoint.py` after connector startup to update only `defuse/endpoint.json` on the Pages branch. The host needs its existing GitHub write access for that update. After Pages deploys it, the same private link reaches the new connector. A named production tunnel can replace this event connector once a DNS route is provisioned.
