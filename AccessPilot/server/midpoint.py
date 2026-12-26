"""Read one mapped midPoint user. Retain only the scoped membership observation."""
import os,re
from datetime import datetime,timezone
from urllib.parse import urlsplit
import httpx

def normalize(plan,user,stamp):
    config=plan['iga']
    if config['provider']!='midPoint' or user.get('oid')!=config['identityId']:
        raise ValueError('Unmapped midPoint user')
    role=config['entitlementId']
    refs=user.get('roleMembershipRef')
    assignments=user.get('assignment')
    def matches(r):
        return isinstance(r,dict) and r.get('oid')==role and r.get('relation','default').split(':')[-1]=='default'
    def clean(r):
        return isinstance(r,dict) and isinstance(r.get('oid'),str) and bool(r['oid']) and (r['oid']!=role or matches(r))
    state='unknown'
    if isinstance(refs,list):
        found=[r for r in refs if matches(r)]
        if found:
            state='present'
            if isinstance(assignments,list) and any(isinstance(a,dict) and matches(a.get('targetRef')) for a in assignments):
                state='direct'
            elif all(induced(r) for r in found):
                state='indirect'
        elif all(clean(r) for r in refs) and not any(isinstance(a,dict) and matches(a.get('targetRef')) for a in (assignments or [])):
            state='absent'
    return {**config,**{k:plan[k] for k in ['ticket','subject','permission']},'id':'MP-'+stamp,
            'time':stamp,'membership':state,'decision':'unknown','provisioning':'unknown'}

def induced(ref):
    metadata=ref.get('@metadata',{})
    if not isinstance(metadata,dict):return False
    p=metadata.get('provenance',{})
    if not isinstance(p,dict):return False
    path=p.get('assignmentPath',{})
    if not isinstance(path,dict):return False
    segments=path.get('segment',[])
    return isinstance(segments,list) and len(segments)>1

def fetch(plan):
    config=plan['iga']
    if config['provider']!='midPoint' or not all(re.fullmatch(r'[a-zA-Z0-9_-]{1,128}',config[k]) for k in ('identityId','entitlementId')):
        raise ValueError('Use explicit midPoint OIDs')
    base=os.environ['AP_MIDPOINT_BASE'].rstrip('/')
    url=urlsplit(base)
    if url.scheme!='https' or not url.hostname or url.username is not None or url.query or url.fragment or not url.path.endswith('/ws/rest'):
        raise ValueError('Set AP_MIDPOINT_BASE to the HTTPS REST root')
    with httpx.Client(timeout=15,follow_redirects=False,trust_env=False) as client:
        r=client.get(base+'/users/'+config['identityId'],headers={'Accept':'application/json'},
            auth=(os.environ['AP_MIDPOINT_USER'],os.environ['AP_MIDPOINT_PASSWORD']))
        r.raise_for_status()
        stamp=datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        return normalize(plan,r.json()['user'],stamp)
