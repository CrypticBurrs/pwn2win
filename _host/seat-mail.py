#!/usr/bin/env python3
"""Use the existing owner alert transport; fixed recipient, stdin-only payload."""
import importlib.util
import json
from pathlib import Path
import re
import sys

ROOT = Path('/home/hakcer/.local/opt/zigbee-stack')

def load_transport():
    spec = importlib.util.spec_from_file_location('castlebot_mail', ROOT / 'castlebot_mail.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

if __name__ == '__main__':
    try:
        module = load_transport()
        if sys.argv[1:] == ['--check']:
            config = json.loads((ROOT / 'alerts.json').read_text())
            assert all(config.get(k) for k in ('host', 'username', 'password', 'from'))
            assert (ROOT / 'castlebot-email-template.html').is_file()
            print('owner mail transport ready; no message sent')
        else:
            payload = json.loads(sys.stdin.read(2049))
            assert payload.get('to') == 'cory@darkcode.ai'
            assert payload.get('subject') == 'pwn2win seat code'
            body = payload.get('text', '')
            assert re.fullmatch(r'Handle: [A-Za-z0-9][A-Za-z0-9 _.-]{1,23}\nCode: [0-9]{6}\nExpires: [0-9T:.-]+Z', body)
            module.send('pwn2win seat code', body, 'Status', 'Seat request',
                        'Share the code with the named defuser to grant a seat.', [],
                        'The code expires in five minutes.', recipient='cory@darkcode.ai',
                        html_body='<pre>' + body + '</pre>')
            print('SMTP accepted')
    except Exception:
        print('Owner mail transport unavailable', file=sys.stderr)
        sys.exit(1)
