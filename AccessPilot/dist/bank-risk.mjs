import {riskView} from './risk.mjs?v=09'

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
  return {people,frames,apps,pairs:[[create,approve],[write,release]],fresh:true,
    snapshot:'Fictional replay 03',source:'Zegs Bank · 10 fictional identities · 3 simulated snapshots'}
}
export function showBank(root){riskView(root,bankModel())}
