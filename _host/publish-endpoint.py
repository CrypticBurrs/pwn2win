"""Publish the current connector hostname without putting the private seat invite in Git."""
import base64
import json
import os
import re
import subprocess
import time

REPO_FILE = "repos/CrypticBurrs/pwn2win/contents/defuse/endpoint.json"

def main():
    invocation = os.environ["INVOCATION_ID"]
    for _ in range(45):
        log = subprocess.check_output(
            ["journalctl", "--user", "_SYSTEMD_INVOCATION_ID=" + invocation, "-o", "cat", "-n", "60"],
            text=True,
        )
        found = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com\b", log)
        if found:
            break
        time.sleep(1)
    else:
        raise RuntimeError("Connector did not report its URL")
    origin = found.group()
    content = (json.dumps({"origin": origin}) + "\n").encode()
    for attempt in range(3):
        current = json.loads(subprocess.check_output(["gh", "api", REPO_FILE + "?ref=master"]))
        if base64.b64decode(current["content"]) == content:
            return
        payload = {"branch": "master", "sha": current["sha"],
                   "message": "ops(event): update public Cloudflare connector",
                   "content": base64.b64encode(content).decode()}
        result = subprocess.run(["gh", "api", "--silent", "--method", "PUT", REPO_FILE, "--input", "-"],
                                input=json.dumps(payload), text=True)
        if result.returncode == 0:
            return
        time.sleep(2**attempt)
    raise RuntimeError("Could not publish connector hostname")

if __name__ == "__main__":
    main()
