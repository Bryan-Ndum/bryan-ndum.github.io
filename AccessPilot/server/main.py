"""Single-tenant private lab service. No directory write endpoints."""
import hashlib, hmac, json, os, secrets, sqlite3, time, re
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
import httpx
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field

root = Path(__file__).resolve().parents[1]
cases = json.loads((root/'server/cases.json').read_text())
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=['localhost','127.0.0.1'])
now = lambda: datetime.now(timezone.utc).isoformat()
@contextmanager
def db():
    path = Path(os.environ.get('AP_DB',root/'private/lab.db'))
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    c = sqlite3.connect(path,timeout=5)
    try:
        with c:
            c.executescript("""
            CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY, salt BLOB, verifier BLOB, role TEXT);
            CREATE TABLE IF NOT EXISTS sessions(id BLOB PRIMARY KEY, name TEXT, expires INTEGER);
            CREATE TABLE IF NOT EXISTS actions(id INTEGER PRIMARY KEY, stamp TEXT, actor TEXT, action TEXT, ref TEXT, value TEXT);
            CREATE TABLE IF NOT EXISTS imports(source TEXT PRIMARY KEY, content TEXT);
            CREATE TABLE IF NOT EXISTS pulse(id INTEGER PRIMARY KEY,stamp INTEGER,files INTEGER,errors INTEGER);
            CREATE TABLE IF NOT EXISTS observations(id INTEGER PRIMARY KEY,ticket TEXT,body TEXT,verdict TEXT,stamp TEXT,actor TEXT,label TEXT,issues TEXT);
            CREATE INDEX IF NOT EXISTS ticket_history ON observations(ticket,id);
            CREATE TABLE IF NOT EXISTS signatures(observation INTEGER,actor TEXT,stamp TEXT,PRIMARY KEY(observation,actor));
            CREATE TABLE IF NOT EXISTS attempts(stamp INTEGER);
            """)
            yield c
    finally:
        c.close()

def derive(password,salt):
    return hashlib.scrypt(password.encode(),salt=salt,n=2**15,r=8,p=3,maxmem=67108864)

def create_user(name,password,role):
    if not re.fullmatch('[a-zA-Z0-9._-]{1,40}',name) or len(password)<14 or len(password)>200 or role not in ('admin','analyst','viewer'):
        raise ValueError('Use a simple username, a 14–200 character password and a lab role.')
    salt=secrets.token_bytes(16)
    with db() as c:
        c.execute('INSERT INTO users VALUES(?,?,?,?)',(name,salt,derive(password,salt),role))

@app.middleware('http')
async def safety(request:Request,call_next):
    if request.method=='POST' and request.headers.get('x-lab')!='AccessPilot':
        return JSONResponse({},status_code=403)
    if request.method=='POST':
        size=request.headers.get('content-length','')
        if not size.isdigit() or len(size)>8 or int(size)>1000000:
            return JSONResponse({},status_code=413)
    result=await call_next(request)
    result.headers.update({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'})
    return result

def digest(s):
    return hashlib.sha256(s.encode()).digest()

def auth(c,r,allowed=('admin','analyst','viewer')):
    row=c.execute('SELECT u.name,u.role FROM sessions s JOIN users u ON u.name=s.name WHERE id=? AND expires>?',(digest(r.cookies.get('sid','')),time.time())).fetchone()
    if not row: raise HTTPException(401)
    if row[1] not in allowed: raise HTTPException(403)
    return row

class Login(BaseModel):
    username:str=Field(max_length=40)
    password:str=Field(max_length=200)

@app.post('/api/login')
def login(body:Login,response:Response):
    with db() as c:
        c.execute('DELETE FROM attempts WHERE stamp<?',(time.time()-60,))
        if c.execute('SELECT count(*) FROM attempts').fetchone()[0]>=12: raise HTTPException(429)
        c.execute('INSERT INTO attempts VALUES(?)',(time.time(),))
        row=c.execute('SELECT salt,verifier FROM users WHERE name=?',(body.username,)).fetchone()
        result=derive(body.password,row[0] if row else bytes(16))
        if not row or not hmac.compare_digest(result,row[1]): return JSONResponse({},status_code=401)
        sid=secrets.token_urlsafe(32)
        c.execute('DELETE FROM sessions WHERE expires<=?',(time.time(),))
        c.execute('INSERT INTO sessions VALUES(?,?,?)',(digest(sid),body.username,time.time()+3600))
        response.set_cookie('sid',sid,httponly=True,samesite='strict',max_age=3600,secure=os.getenv('AP_HTTPS')=='1')
        return {'ok':True}

@app.post('/api/logout')
def logout(request:Request,response:Response):
    with db() as c:
        c.execute('DELETE FROM sessions WHERE id=?',(digest(request.cookies.get('sid','')),))
    response.delete_cookie('sid')
    return {}

def state(c):
    trail=[]; statuses={}; suite=[]
    for stamp,user,action,ref,v in c.execute('SELECT stamp,actor,action,ref,value FROM actions ORDER BY id'):
        trail.append(dict(time=stamp,actor=user,action=action,ref=ref,value=v))
        if action=='review': statuses[ref]=v
        if action=='save': suite.append(dict(ref=ref,m=int(v)))
        if action=='remove': suite.remove(dict(ref=ref,m=int(v)))
    return dict(version=len(trail),state=dict(statuses=statuses,suite=suite,trail=trail[::-1]))

@app.get('/api/workspace')
def workspace(request:Request):
    with db() as c:
        name,role=auth(c,request)
        sources=[r[0] for r in c.execute('SELECT source FROM imports')] if role=='admin' else []
        return dict(**state(c),user=name,role=role,sources=sources,ai=bool(os.getenv('OPENAI_API_KEY')) and role=='admin')

class Change(BaseModel):
    action:str
    ref:str
    value:str=Field(max_length=600)
    version:int

@app.post('/api/change')
def change(request:Request,body:Change):
    with db() as c:
        user,_=auth(c,request,('admin','analyst'))
        c.execute('BEGIN IMMEDIATE')
        data=state(c)
        if body.version!=data['version']: raise HTTPException(409)
        a,r,v=body.action,body.ref,body.value
        valid=a=='run' and r=='suite' and re.fullmatch(r'\d+ of \d+ passed',v)
        if r in cases:
            valid=(a=='note' and v.strip()) or (a=='review' and v in ['Open','Investigating','Reviewed'])
            if a in ['save','remove'] and cases[r]['code']=='restore' and re.fullmatch('[0-7]',v):
                exists={'ref':r,'m':int(v)} in data['state']['suite']
                valid=exists==(a=='remove')
        if not valid: raise HTTPException(422)
        c.execute('INSERT INTO actions(stamp,actor,action,ref,value) VALUES(?,?,?,?,?)',(now(),user,a,r,v))
        return state(c)

@app.get('/api/snapshot/{source}')
def snapshot(request:Request,source:str):
    with db() as c:
        auth(c,request,('admin',))
        row=c.execute('SELECT content FROM imports WHERE source=?',(source,)).fetchone()
        if not row: raise HTTPException(404)
        return json.loads(row[0])[:200]

class Subject(BaseModel):
    ref:str

@app.post('/api/summarize')
def summarize(request:Request,body:Subject):
    with db() as c:
        auth(c,request,('admin',))
    case=next((x for x in cases.values() if x['ref']==body.ref),None)
    if not case: raise HTTPException(404)
    key=os.getenv('OPENAI_API_KEY')
    if not key: raise HTTPException(503)
    try:
        res=httpx.post('https://api.openai.com/v1/responses',headers={'Authorization':'Bearer '+key},
            json={'model':os.getenv('AP_MODEL','gpt-4.1-mini'),'store':False,'max_output_tokens':420,
            'instructions':'Summarize this fictional IAM incident, cite event IDs, distinguish unknowns, recommend a read-only verification. No actions.',
            'input':json.dumps(case)},timeout=30)
        res.raise_for_status()
        text=' '.join(v['text'] for item in res.json()['output'] for v in item.get('content',[]) if v.get('type')=='output_text')
        if not text: raise ValueError()
        return {'text':text}
    except (httpx.HTTPError,KeyError,TypeError,ValueError):
        raise HTTPException(502) from None

@app.get('/api/ledger')
def ledger_list(request:Request,before:int=9223372036854775807):
    from .ledger import history
    if not 0<before<=9223372036854775807:raise HTTPException(422)
    with db() as c:
        auth(c,request,('admin','analyst'))
        return history(c,before)

@app.get('/api/monitor-status')
def monitor_status(request:Request):
    with db() as c:
        auth(c,request,('admin','analyst'))
        row=c.execute('SELECT stamp,files,errors FROM pulse WHERE id=1').fetchone()
        if not row:return {'status':'No folder watcher recorded'}
        stamp,files,errors=row
        age=max(0,int(time.time()-stamp))
        status='Check watcher' if age>30 else 'Input rejected' if errors else 'Empty inbox' if not files else 'Watcher active'
        return dict(status=status,seconds=age,files=files,errors=errors)

@app.get('/api/ledger/{index}')
def ledger_detail(request:Request,index:int):
    if not 0<index<9223372036854775807:raise HTTPException(422)
    with db() as c:
        auth(c,request,('admin','analyst'))
        row=c.execute('SELECT body FROM observations WHERE id=?',(index,)).fetchone()
        if not row:raise HTTPException(404)
        return json.loads(row[0])

@app.post('/api/ledger')
def ledger_submit(request:Request,body:dict):
    from .ledger import observe
    with db() as c:
        user,_=auth(c,request,('admin','analyst'))
    try:return observe(body,user)
    except (ValueError,TypeError,RecursionError):raise HTTPException(422) from None

@app.post('/api/ledger/{index}/sign')
def ledger_sign(request:Request,index:int):
    from .ledger import sign
    if not 0<index<9223372036854775807:raise HTTPException(422)
    with db() as c:
        user,_=auth(c,request,('admin','analyst'))
        try:return sign(c,index,user)
        except ValueError:raise HTTPException(409) from None


@app.get('/')
@app.get('/index.html')
def index():
    return HTMLResponse((root/'dist/index.html').read_text().replace('<head>','<head><meta name="server">'))

app.mount('/',StaticFiles(directory=root/'dist'))

