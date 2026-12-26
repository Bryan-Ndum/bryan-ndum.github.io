"""Isolated offline exercise. No credentials, network or directory writes."""
import csv, json, subprocess, sys
from pathlib import Path
from .ledger import observe

def run(folder, ticket):
    folder.mkdir(mode=0o700,parents=True,exist_ok=False)
    subject='LAB-USER'
    at=lambda h:'2026-01-02T'+h+':00Z'
    jobs=[dict(workflow=job,inputs=inputs,authorizedActor='svc-'+job,expectedOutput=output)
          for job,inputs,output in [('Ledger',[],'totals.csv'),('Settlement',['totals.csv'],'decision.csv'),('Archive',['decision.csv'],'archive.csv')]]
    records=[]
    def add(kind,source,stamp,key,**fields):
        records.append(dict(subject=subject,id=key,type=kind,source=source,time=at(stamp),**fields))
    add('run','Scheduler','08:55','prior',workflow='Ledger',actor=subject,success=True)
    plan=dict(version=3,subject=subject,permission='Posting',cutoff=at('09:00'),until=at('10:00'),
              ticket=ticket,account='worker',group='Posting',adAt=at('10:00'),userId='user1',groupId='group1',
              jobs=jobs,records=records,historyComplete=True,runsComplete=True)
    def audit(key,stamp,action):
        return dict(id=key,activityDateTime=at(stamp),activityDisplayName=action,result='success',
                    targetResources=[dict(type='User',id='user1'),dict(type='Group',id='group1')])
    graph={'value':[audit('01','09:01','Remove member from group')]}
    jira={'issues':[dict(key=ticket,fields=dict(status=dict(name='Done')))]}
    ad=[dict(Account='other',Group='Posting',Status='Direct member')]
    add('effective','Application','10:00','final',permission='Posting',active=False)
    with (folder/'transactions.csv').open('w',newline='') as f:
        csv.writer(f).writerows([[10],[20],[-5]])
    for i,job in enumerate(jobs):
        name=job['workflow']
        source=folder/(job['inputs'] or ['transactions.csv'])[0]
        output=folder/job['expectedOutput']
        with source.open() as f:
            total=sum(int(row[0]) for row in csv.reader(f))
        output.write_text(str(total)+'\n')
        add('delegation','Registry','10:00','d'+str(i),workflow=name,active=False)
        add('run','Scheduler','09:'+str(10+i*10),'run'+str(i),workflow=name,actor=job['authorizedActor'],success=True)
        if int(output.read_text())!=25:raise ValueError('Unexpected batch result')
        add('receipt','Destination','09:'+str(12+i*10),'out'+str(i),workflow=name,run='run'+str(i),output=output.name)
    delayed=next(e for e in records if e['id']=='out1')
    records.remove(delayed)
    def save(stage):
        raw=subprocess.check_output(['node','server/monitor.mjs','combine'],cwd=Path(__file__).resolve().parent.parent,
             input=json.dumps([plan,dict(entra=graph,jira=jira,ad=ad)]),text=True)
        bundle=json.loads(raw)
        (folder/(stage+'.json')).write_text(json.dumps(bundle,indent=2))
        return observe(bundle,'@lab')
    results=[save('1-awaiting')]
    records.append(delayed)
    results.append(save('2-delivered'))
    graph['value'].extend([audit('02','09:51','Add member to group'),audit('03','09:55','Remove member from group')])
    results.append(save('3-reopened'))
    return results

if __name__=='__main__':
    print(json.dumps(run(Path(sys.argv[1]),sys.argv[2]),indent=2))
