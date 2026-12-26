import os, tempfile, unittest, json
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from server.main import app,create_user
from server.manage import store

class Lab(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory()
        cls.env=patch.dict(os.environ,AP_DB=cls.tmp.name+'/lab.db',OPENAI_API_KEY='fake-test')
        cls.env.start()
        for role in ['analyst','viewer','admin']:
            create_user(role,'test-only-password',role)
    @classmethod
    def tearDownClass(cls):
        cls.env.stop();cls.tmp.cleanup()
    def client(self,role=None):
        c=TestClient(app,base_url='http://localhost',headers={'X-Lab':'AccessPilot'})
        if role:
            r=c.post('/api/login',json={'username':role,'password':'test-only-password'})
            self.assertEqual(r.status_code,200)
        return c
    def test_auth(self):
        c=self.client()
        self.assertEqual(c.get('/api/workspace').status_code,401)
        self.assertIn('name="server"',c.get('/').text)
        self.assertIn('javascript',c.get('/app.mjs').headers['content-type'])
        self.assertEqual(c.post('/api/login',json={'username':'admin','password':'bad'}).status_code,401)
        c=self.client('viewer')
        self.assertEqual(c.post('/api/change',json=dict(action='note',ref='IAM-1042',value='X',version=0)).status_code,403)
        self.assertEqual(c.get('/api/snapshot/AD').status_code,403)
        c.post('/api/logout')
        self.assertEqual(c.get('/api/workspace').status_code,401)
    def test_review(self):
        c=self.client('analyst')
        version=c.get('/api/workspace').json()['version']
        data=dict(action='save',ref='IAM-1042',value='7',version=version)
        self.assertEqual(c.post('/api/change',json=data,headers={'X-Lab':''}).status_code,403)
        self.assertEqual(c.post('/api/change',json={**data,'value':'9'}).status_code,422)
        self.assertEqual(c.post('/api/change',json=data).status_code,200)
        self.assertEqual(c.post('/api/change',json=data).status_code,409)
        self.assertEqual(c.get('/api/workspace').json()['state']['suite'][0]['m'],7)
    def test_snapshots(self):
        c=self.client('admin')
        for k,v in [('Entra',{'value':[dict(activityDateTime='2026',activityDisplayName='test',result='success')]}),('AD',[dict(Account='x',Group='y',Status='Member')]),('Jira',{'issues':[{'key':'LAB-1','fields':{'status':{'name':'open'},'updated':'2026'}}]})]:
            self.assertEqual(store(k,v),1)
            self.assertEqual(len(c.get('/api/snapshot/'+k).json()),1)
    @patch('server.main.httpx.post')
    def test_model(self,mock):
        mock.return_value.json.return_value={'output':[{'content':[{'type':'output_text','text':'draft'}]}]}
        self.assertEqual(self.client('admin').post('/api/summarize',json={'ref':'EMP-0001','extra':'omit-me'}).json()['text'],'draft')
        self.assertNotIn('omit-me',mock.call_args.kwargs['json']['input'])
        self.assertEqual(self.client('viewer').post('/api/summarize',json={'ref':'EMP-0001'}).status_code,403)

