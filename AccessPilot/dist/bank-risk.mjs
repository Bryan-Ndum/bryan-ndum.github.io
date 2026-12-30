import {riskView} from './risk.mjs?v=10'

// Independent, synthetic examples. The public app never calls the private API.
export function bankModel(){
  const create='wire-create',approve='wire-approve',write='loan-underwrite',release='loan-release'
  const staff=[
    ['Louis Flores','Wire specialist',[create],[approve]],
    ['Kwame Martin','Wire supervisor',[approve],[]],
    ['Chloe Okafor','Wire supervisor',[approve],[]],
    ...['Luke Okafor','Mateo Santos','Nia Nyong','Morgan Lin'].map(name=>[name,'Wire specialist',[create],[]]),
    ['Imani Lin','Underwriter',[write],[release]],
    ['Alex Green','Loan supervisor',[release],[]],
    ['Sam Davis','Underwriter',[write],[]]
  ]
  const people=staff.map(([name,title,expected,extra],i)=>({
    name,title,expected,extra,actual:expected.concat(extra),id:'Demo '+(i+1),state:'Employed',status:'Disabled'
  }))
  const frames=['09:00','09:30','10:00'].map((t,i)=>({
    stamp:t+' UTC',rows:people.map((p,j)=>{
      const keys=(j===0&&i===1)||(j===7&&i<2)?p.expected:p.actual
      return [p.id,keys.map(k=>'ZB-App-'+k).join(', '),p.status]
    })
  }))
  const apps={}
  for(const k of [create,approve])apps[k]=['Wire Desk','Demo 2']
  for(const k of [write,release])apps[k]=['Loan servicing','Demo 9']
  const inventory={
    agents:[
      {id:'Service 051',purpose:'Reconcile wire batches',owner:'Demo 2',issues:['Expired mandate']},
      {id:'Agent 005',purpose:'Summarize wire exceptions',owner:'Demo 2',issues:['Write outside read scope']},
      {id:'Service 096',purpose:'Prepare loan statements',owner:'Demo 9',issues:[]},
      {id:'Agent 021',purpose:'Summarize loan exceptions',owner:null,issues:['No owner']}
    ],
    crypto:[
      {id:'C1001',app:'Wire Desk',kind:'API signing',algorithm:'RSA',owner:'Demo 2',vendor:true,tested:false},
      {id:'C1002',app:'Wire Desk',kind:'TLS',algorithm:'ECDSA',owner:'Demo 2',vendor:false,tested:false},
      {id:'C1003',app:'Loan servicing',kind:'Document signing',algorithm:'RSA',owner:'Demo 9',vendor:true,tested:true}
    ],
    series:[{id:'Demo 2',x:[20,23,18,22,24,19,20,21,25,22,23,64]},
      {id:'Demo 9',x:[18,20,21,19,22,20,19,18,22,23,24,21]}]
  }
  return {inventory,people,frames,apps,pairs:[[create,approve],[write,release]],fresh:true,
    snapshot:'Fictional replay 03',source:'Zegs Bank · 10 fictional identities · 3 simulated snapshots'}
}
export function showBank(root){riskView(root,bankModel())}
