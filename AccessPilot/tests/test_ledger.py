import json, os, tempfile, unittest, subprocess, sys, sqlite3
from pathlib import Path
from unittest.mock import patch, Mock
from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient
from server.main import app,create_user,db,root
from server.ledger import observe,backup,history
from server.manage import pull
from server.transfer_lab import run

def sample(mode='clean'):
    return json.loads(subprocess.check_output(['node','server/monitor.mjs','sample',mode],cwd=root))

class Ledger(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir=Path(tmp.name)
        env=patch.dict(os.environ,AP_DB=str(self.dir/'test.db'))
        env.start()
        self.addCleanup(env.stop)
    def client(self,name,role='analyst'):
        create_user(name,'fixture-only-password',role)
        c=TestClient(app,base_url='http://localhost',headers={'X-Lab':'AccessPilot'})
        self.addCleanup(c.close)
        self.assertEqual(c.post('/api/login',json=dict(username=name,password='fixture-only-password')).status_code,200)
        return c
    def test_independence_and_reopening(self):
        a,b,c=self.client('one'),self.client('two'),self.client('three','admin')
        post=lambda who,i:who.post('/api/ledger/'+str(i)+'/sign',json={})
        self.assertEqual(a.post('/api/ledger',json=sample('pending')).json()['status'],'Incomplete')
        self.assertEqual(post(b,1).status_code,409)
        i=a.post('/api/ledger',json=sample()).json()['id']
        self.assertEqual(post(a,i).status_code,409)
        self.assertEqual(post(b,i).json()['signatures'],1)
        self.assertEqual(post(b,i).status_code,409)
        self.assertEqual(post(c,i).json()['signatures'],2)
        self.assertEqual(a.post('/api/ledger',json=sample('reopened')).json()['change'],'Reopened')
        rows=c.get('/api/ledger').json()
        self.assertFalse(rows[1]['current'])
        self.assertEqual(rows[0]['reviewers'],[])
        self.assertEqual(len(rows[1]['reviewers']),2)
        self.assertEqual(c.get('/api/ledger/2').json(),sample())
        self.assertEqual(post(b,i).status_code,409)
    def test_viewer_and_bounds(self):
        c=self.client('read','viewer')
        self.assertEqual(c.get('/api/ledger').status_code,403)
        self.assertEqual(c.get('/api/ledger/1').status_code,403)
        self.assertEqual(c.post('/api/ledger',json=sample()).status_code,403)
        self.assertEqual(c.post('/api/ledger/1/sign',json={}).status_code,403)
        self.assertEqual(c.post('/api/ledger',json={'a':'x'*1000001}).status_code,413)
    def test_history_preserved(self):
        observe(sample('reopened'),'a')
        with self.assertRaises(ValueError):observe(sample(),'a')
        d=sample('reopened')
        d['records'][0]['source']='replacement'
        with self.assertRaises(ValueError):observe(d,'a')
        with db() as conn:self.assertEqual(len(history(conn,100)),1)
    def test_parallel_idempotent(self):
        d=sample()
        with ThreadPoolExecutor(6) as pool:
            self.assertEqual({v['id'] for v in pool.map(lambda _:observe(d,'a'),range(12))},{1})
    def test_offline_pipeline(self):
        steps=run(self.dir/'exercise','AP-88')
        self.assertEqual([x['status'] for x in steps],['Incomplete','Verified','Failed'])
        self.assertEqual(steps[-1]['issues'],['Grant history'])
        self.assertEqual((self.dir/'exercise/archive.csv').read_text().strip(),'25')
    def test_restart_and_recovery(self):
        folder=self.dir/'feed';folder.mkdir()
        def once(mode):
            (folder/'one.json').write_text(json.dumps(sample(mode)))
            return json.loads(subprocess.check_output([sys.executable,'-m','server.ledger','once',str(folder)],cwd=root))
        self.client('temp')
        self.assertEqual(once('clean')['status'],'Verified')
        target=self.dir/'backup.db'
        backup(target)
        with self.assertRaises(FileExistsError):backup(target)
        os.environ['AP_DB']=str(target)
        with db() as c:self.assertEqual(c.execute('select count(*) from sessions').fetchone()[0],0)
        self.assertEqual(once('reopened')['change'],'Reopened')
    @patch.dict(os.environ,AP_GRAPH_TOKEN='test')
    @patch('server.manage.httpx.get')
    def test_connector_paging(self,get):
        link='https://graph.microsoft.com/v1.0/auditLogs/directoryAudits?$skiptoken=next'
        get.return_value.json.side_effect=[{'value':[1],'@odata.nextLink':link},{'value':[2]}]
        self.assertEqual(pull('Entra',sample())['value'],[1,2])
        self.assertEqual(get.call_args.args[0],link)
        self.assertIn('$filter',get.call_args_list[0].kwargs['params'])
    @patch.dict(os.environ,AP_JIRA_SITE='lab',AP_JIRA_PROJECT='IAM',AP_JIRA_EMAIL='test',AP_JIRA_TOKEN='test')
    @patch('server.manage.httpx.get')
    def test_ticket_scope(self,get):
        pull('Jira',sample())
        self.assertEqual(get.call_args.kwargs['params']['jql'],'key = IAM-1042')
        with self.assertRaises(ValueError):pull('Jira',dict(ticket='OTHER-2'))
    def test_linked_follow_up(self):
        observe(sample('reopened'),'tester')
        d=sample()
        d.update(ticket='IAM-1043',followUpOf='IAM-1042')
        with self.assertRaises(ValueError):observe(d,'tester')
        for k in ('cutoff','until'):d[k]=d[k].replace('12-18','12-19')
        for e in d['records']:e['time']=e['time'].replace('12-18','12-19')
        self.assertEqual(observe(d,'tester')['change'],'Follow-up for IAM-1042')
        with db() as conn:self.assertEqual([r['status'] for r in history(conn,100)],['Verified','Failed'])
    def test_stale_monitor(self):
        client=self.client('monitor')
        with db() as conn:conn.execute('INSERT INTO pulse VALUES(1,1,2,0)')
        self.assertEqual(client.get('/api/monitor-status').json()['status'],'Check watcher')
