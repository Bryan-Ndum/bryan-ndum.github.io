"""Run from the checkout with python -m server.manage."""
import argparse, csv, getpass, json, os, re
from pathlib import Path
import httpx
from .main import create_user,db

def normalize(source,records):
    if source=='AD':
        return [[x['Account'],x['Group'],x['Status']] for x in records]
    if source=='Entra':
        return [[str((x.get('targetResources') or [{}])[0].get('id','unknown')),
                 x['activityDateTime']+' '+x['activityDisplayName'],x['result']] for x in records['value']]
    if source=='Jira':
        return [[x['key'],x['fields']['updated'],x['fields']['status']['name']] for x in records['issues']]
    raise ValueError('Unknown source')

def store(source,data):
    rows=normalize(source,data)
    if any(not isinstance(s,str) or not s.strip() or len(s)>600 for row in rows for s in row):
        raise ValueError('Missing or oversized snapshot field')
    with db() as c:
        c.execute('INSERT OR REPLACE INTO imports VALUES(?,?)',(source,json.dumps(rows)))
    return len(rows)

def pull(source,plan=None):
    if source=='Entra':
        url='https://graph.microsoft.com/v1.0/auditLogs/directoryAudits'
        params={'$top':100}
        if plan:
            from datetime import datetime
            for field in ('cutoff','until'):
                datetime.strptime(plan[field],'%Y-%m-%dT%H:%M:%SZ')
            params['$filter']='activityDateTime ge '+plan['cutoff']+' and activityDateTime le '+plan['until']
        result={'value':[]}
        link=url
        for _ in range(20 if plan else 1):
            if not isinstance(link,str) or (link!=url and not link.startswith(url+'?')):
                raise ValueError('Unexpected continuation')
            res=httpx.get(link,params=params if link==url else None,
                headers={'Authorization':'Bearer '+os.environ['AP_GRAPH_TOKEN']},timeout=20,follow_redirects=False)
            res.raise_for_status()
            page=res.json()
            result['value'].extend(page['value'])
            link=page.get('@odata.nextLink')
            if not link:return result
        result['@odata.nextLink']=link
        return result
    elif source=='Jira':
        site,project=os.environ['AP_JIRA_SITE'],os.environ['AP_JIRA_PROJECT']
        if not re.fullmatch('[a-z0-9-]+',site) or not re.fullmatch('[A-Z][A-Z0-9]+',project):
            raise ValueError('Expected site slug and project key')
        query=f'project = {project} ORDER BY updated DESC'
        if plan:
            if not re.fullmatch(project+'-[0-9]+',plan['ticket']):raise ValueError('Wrong Jira project')
            query='key = '+plan['ticket']
        res=httpx.get('https://'+site+'.atlassian.net/rest/api/3/search/jql',
            params={'jql':query,'fields':'status,updated','maxResults':100},
            auth=(os.environ['AP_JIRA_EMAIL'],os.environ['AP_JIRA_TOKEN']),timeout=20)
    else: raise ValueError('Use an AD CSV export')
    res.raise_for_status()
    return res.json()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('task',choices=['user','import','pull'])
    parser.add_argument('name')
    parser.add_argument('value',nargs='?')
    args=parser.parse_args()
    if args.task=='user':
        create_user(args.name,getpass.getpass('New lab password: '),args.value)
    else:
        if args.task=='pull': data=pull(args.name)
        else:
            with Path(args.value).open(encoding='utf-8-sig') as f:
                data=list(csv.DictReader(f)) if args.name=='AD' else json.load(f)
        print('Stored records:',store(args.name,data))
