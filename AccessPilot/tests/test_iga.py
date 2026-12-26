import os,json,tempfile,unittest,subprocess
from unittest.mock import patch
from server.midpoint import normalize,fetch
from server.ledger import observe
from server.main import root

class Governance(unittest.TestCase):
    def setUp(self):
        self.plan=json.loads(subprocess.check_output(['node','server/monitor.mjs','sample','clean'],cwd=root))
        self.plan['iga']=dict(provider='midPoint',identityId='u1',entitlementId='g1')
        self.stamp=self.plan['until']
        self.user=dict(oid='u1',roleMembershipRef=[dict(oid='g1',relation='org:default')])
    def test_memberships(self):
        def check(expected,**values):
            self.assertEqual(normalize(self.plan,dict(self.user,**values),self.stamp)['membership'],expected)
        check('present')
        check('direct',assignment=[dict(targetRef=dict(oid='g1'))])
        check('indirect',roleMembershipRef=[{'oid':'g1','@metadata':{'provenance':{'assignmentPath':{'segment':[{},{}]}}}}])
        check('absent',roleMembershipRef=[])
        check('unknown',roleMembershipRef=None)
        check('unknown',roleMembershipRef=[dict(oid='g1',relation='org:owner')])
        check('unknown',roleMembershipRef=[],assignment=[dict(targetRef=dict(oid='g1'))])
        with self.assertRaises(ValueError):normalize(self.plan,dict(oid='other'),self.stamp)
    @patch.dict(os.environ,AP_MIDPOINT_BASE='https://lab.example/midpoint/ws/rest',AP_MIDPOINT_USER='reader',AP_MIDPOINT_PASSWORD='test-only')
    @patch('server.midpoint.httpx.Client')
    def test_read(self,client):
        get=client.return_value.__enter__.return_value.get
        get.return_value.json.return_value={'user':dict(self.user,emailAddress='omit@example.invalid')}
        record=fetch(self.plan)
        self.assertNotIn('emailAddress',record)
        self.assertEqual(get.call_args.args[0],'https://lab.example/midpoint/ws/rest/users/u1')
        self.assertEqual(record['decision'],'unknown')
        with patch.dict(os.environ,AP_MIDPOINT_BASE='http://lab.example/ws/rest'):
            with self.assertRaises(ValueError):fetch(self.plan)
        self.assertEqual(get.call_count,1)
    def test_end_to_end(self):
        with tempfile.TemporaryDirectory() as folder,patch.dict(os.environ,AP_DB=folder+'/lab.db'):
            s=normalize(self.plan,self.user,self.stamp)
            data=json.loads(subprocess.check_output(['node','server/monitor.mjs','combine'],input=json.dumps([self.plan,{'iga':s}]),text=True,cwd=root))
            self.assertEqual(observe(data,'test')['status'],'Failed')
            with self.assertRaises(ValueError):observe(self.plan,'test')
            with self.assertRaises(ValueError):observe({k:v for k,v in self.plan.items() if k!='iga'},'test')
            data['igaHistory'].append(dict(s,id='second',time=self.stamp.replace('10:00','10:01'),membership='absent'))
            self.assertEqual(observe(data,'test')['status'],'Verified')
