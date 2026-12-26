"""Capture one read-only evidence bundle to stdout. Use only on a lab machine."""
import csv
import json
import subprocess
import sys
from pathlib import Path
from .manage import pull

def capture(plan, ad_csv, sources):
    values = {}
    for name in sources:
        if name=='midPoint':
            from .midpoint import fetch
            values['iga']=fetch(plan)
            continue
        if name not in ('Entra','Jira'):
            raise ValueError("Expected midPoint, Entra or Jira")
        values[name.lower()] = pull(name,plan)
    if ad_csv != '-':
        with open(ad_csv,encoding='utf-8-sig') as f:
            values['ad'] = list(csv.DictReader(f))
    subprocess.run(['node','server/monitor.mjs','combine'],cwd=Path(__file__).resolve().parent.parent,
                   input=json.dumps([plan,values]),text=True,check=True)

if __name__ == '__main__':
    capture(json.loads(Path(sys.argv[1]).read_text(encoding='utf-8-sig')),sys.argv[2],sys.argv[3:])
