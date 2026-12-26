"""Local monitoring ledger. The Node evaluator is shared with the browser."""
import json, os, sqlite3, subprocess, sys, time, threading
from functools import wraps
from pathlib import Path
from .main import db, now, root

def encode(obj):
    return json.dumps(obj,sort_keys=True,separators=(',',':'),allow_nan=False)

slots=threading.BoundedSemaphore(3)
def limited(fn):
    @wraps(fn)
    def run(*args):
        with slots:return fn(*args)
    return run

@limited
def evaluate(bundle):
    raw=encode(bundle)
    if len(raw)>1000000:
        raise ValueError("Oversized evidence")
    result=subprocess.run(['node',str(root/'server/evaluate.mjs')],input=raw,text=True,
                          capture_output=True,timeout=12,env={'PATH':os.environ['PATH']})
    if result.returncode:
        raise ValueError('Invalid evidence')
    return json.loads(result.stdout)

def latest(c,ticket):
    return c.execute('SELECT id,body,verdict FROM observations WHERE ticket=? ORDER BY id DESC LIMIT 1',(ticket,)).fetchone()

def observe(bundle,actor):
    report=evaluate(bundle)
    key=bundle['ticket']
    with db() as c:
        c.execute('BEGIN IMMEDIATE')
        prior=latest(c,key)
        label='First observation'
        if not prior and 'followUpOf' in bundle:
            previous=bundle['followUpOf']
            if not isinstance(previous,str):raise ValueError('Invalid predecessor')
            prev=latest(c,previous)
            if not prev or prev[2]!='Failed':raise ValueError('Missing failed predecessor')
            base=json.loads(prev[1])
            if (base.get('iga') and base['iga']!=bundle.get('iga')) or bundle['cutoff']<=base['until'] or any(base[k]!=bundle[k] for k in ['subject','permission','jobs']):
                raise ValueError('Remediation requires a later window with the same scope')
            label='Follow-up for '+previous
        if prior:
            index,raw,status=prior
            old=json.loads(raw)
            if old==bundle:
                return dict(id=index,change='Unchanged',**report)
            if old.get('followUpOf')!=bundle.get('followUpOf') or any(old[k]!=bundle[k] for k in ['subject','permission','cutoff','jobs']) or bundle['until']<old['until']:
                raise ValueError('Changed scope or earlier window')
            if old.get('iga') and old['iga']!=bundle.get('iga'):
                raise ValueError('Changed IGA mapping')
            snapshots=old.get('igaHistory',[])
            if snapshots and bundle.get('igaHistory',[])[:len(snapshots)]!=snapshots:
                raise ValueError('Earlier governance observations must be preserved')
            records={e['id']:e for e in bundle['records']}
            if any(records.get(e['id'])!=e for e in old['records']):
                raise ValueError('Previous evidence missing or changed')
            label='Reopened' if status=='Verified' and report['status']!='Verified' else 'Evidence updated'
        index=c.execute('INSERT INTO observations(ticket,body,verdict,stamp,actor,label,issues) VALUES(?,?,?,?,?,?,?)',
            (key,encode(bundle),report['status'],now(),actor,label,encode(report['issues']))).lastrowid
        return dict(id=index,change=label,**report)

def sign(c,index,user):
    c.execute('BEGIN IMMEDIATE')
    row=c.execute('SELECT ticket,actor,verdict FROM observations WHERE id=?',(index,)).fetchone()
    if not row or latest(c,row[0])[0]!=index or row[2]!='Verified' or user==row[1]:
        raise ValueError('Independent review requires the current verified observation')
    prior=c.execute('SELECT actor FROM signatures WHERE observation=?',(index,)).fetchall()
    if len(prior)>=2 or (user,) in prior:
        raise ValueError('Two distinct reviewers required')
    c.execute('INSERT INTO signatures VALUES(?,?,?)',(index,user,now()))
    return {'signatures':len(prior)+1}

def history(c,before):
    rows=c.execute('SELECT id,ticket,verdict,stamp,actor,label,issues FROM observations WHERE id<? ORDER BY id DESC LIMIT 50',(before,)).fetchall()
    return [dict(id=i,ticket=t,status=v,stamp=s,actor=a,change=l,issues=json.loads(f),
                 current=latest(c,t)[0]==i,reviewers=[dict(actor=u,stamp=at) for u,at in c.execute('SELECT actor,stamp FROM signatures WHERE observation=? ORDER BY stamp',(i,))])
             for i,t,v,s,a,l,f in rows]

def backup(target):
    with Path(target).open('xb'):
        pass
    os.chmod(target,0o600)
    dest=sqlite3.connect(target)
    try:
        with db() as c:
            c.backup(dest)
        with dest:
            dest.execute('DELETE FROM sessions')
            if dest.execute('PRAGMA integrity_check').fetchone()[0]!='ok':
                raise ValueError('Backup integrity check failed')
    finally:
        dest.close()

def watch(folder,once=False):
    seen={}
    while True:
        files=sorted(Path(folder).glob('*.json'))
        errors=0
        for file in files:
            try:
                stat=file.stat()
                marker=(stat.st_mtime_ns,stat.st_size,stat.st_ino)
                if seen.get(file)==marker:
                    continue
                if stat.st_size>1000000 or file.is_symlink():
                    raise ValueError()
                body=json.loads(file.read_text(encoding='utf-8-sig'))
                result=observe(body,'@watcher')
                print(encode(dict(ticket=body['ticket'],**result)),flush=True)
                seen[file]=marker
            except (OSError,ValueError,TypeError,RecursionError,subprocess.SubprocessError,sqlite3.Error):
                print(encode(dict(file=file.name,error='Evidence rejected or unavailable')),file=sys.stderr,flush=True)
                errors+=1
                if once: raise
        if not once:
            with db() as c:c.execute('INSERT OR REPLACE INTO pulse VALUES(1,?,?,?)',(int(time.time()),len(files),errors))
        if once:return
        time.sleep(5)

if __name__=='__main__':
    mode,path=sys.argv[1:]
    if mode=='backup':backup(path)
    elif mode in ('watch','once') and Path(path).is_dir():watch(path,mode=='once')
    else:raise SystemExit('Use backup NEW_FILE or watch/once EXISTING_DIRECTORY')
