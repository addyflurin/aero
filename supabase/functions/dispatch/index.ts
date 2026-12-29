import {lookup,route,placeDetails} from './maps.ts'
import {checkout,confirmPayment,notify} from './services.ts'
import {createClient} from 'npm:@supabase/supabase-js@2'
import {change,view,initial} from './core.mjs'
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Content-Type':'application/json'}
const reply=(o:unknown)=>new Response(JSON.stringify(o),{headers})
Deno.serve(async req=>{
if(req.method==='OPTIONS')return new Response('ok',{headers})
try{
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}})
const {data:{user}}=await db.auth.getUser((req.headers.get('Authorization')||'').replace(/^Bearer /,''))
if(!user?.email_confirmed_at)return reply({error:'Sign in with a verified email.'})
const body=await req.text()
if(body.length>10000)return reply({error:'Request too large'})
const {action,data}=JSON.parse(body)
if(['places','route','book'].includes(action)){
 const {data:allowed,error}=await db.rpc('transfer_api_quota',{p_user:user.id})
 if(error||!allowed)throw Error('Search limit reached. Try again later.')
}
if(action==='places')return reply({places:await lookup(data.q)})
if(action==='route')return reply({route:await route(data.from,data.to)})
if(action==='book'){
 const from=await placeDetails(data.fromPlace?.id),to=await placeDetails(data.toPlace?.id)
 if(!from.country||from.country!==to.country)throw Error('Cross-border transfers are currently unavailable')
 data.fromPlace=from;data.toPlace=to;data.from=from.label;data.to=to.label
 data.route=await route(from.id,to.id);data.verifiedRoute=true
}
for(let i=0;i<4;i++){
const {data:row,error}=await db.rpc('transfer_read')
if(error)throw Error('Database not configured')
const state={...initial(),...row.payload}
let me=state.people.find((p:any)=>p.id===user.id)
const fresh=!me
if(!me){
const f=user.user_metadata,role=user.id===Deno.env.get('ADMIN_USER_ID')?'Admin':['Agency','Supplier','Driver'].includes(f.role)?f.role:'Customer'
me={id:user.id,email:user.email,role,name:String(f.name||user.email),phone:String(f.phone||''),country:String(f.country||''),business:String(f.business||''),parent:role==='Driver'?String(f.parent||''):null,vehicle:String(f.vehicle||''),status:['Admin','Customer'].includes(role)?'Active':'Pending'}
state.people.push(me)}
let ref
if(action==='checkout'){
const ride=state.rides.find((r:any)=>r.id===data.id&&r.owner===me.id&&r.status==='Unpaid')
if(!ride||me.status!=='Active')throw Error('Booking unavailable')
if(ride.checkoutUrl)return reply({redirect:ride.checkoutUrl})
if(Date.now()-ride.created>84600000)throw Error('Booking payment window is closing. Create a new booking.')
const session=await checkout(ride)
ride.checkoutUrl=session.url
ride.session=session.id
}else if(action==='verify'){
const payment=await confirmPayment(data.token)
const ride=state.rides.find((r:any)=>r.id===payment.client_reference_id&&r.owner===me.id&&r.session===payment.id)
if(!ride||payment.amount_total!==Math.round(ride.price*100))throw Error('Check payment with support')
ref=ride.id
if(!ride.paid)change(state,{...me,role:'Admin'},'pay',{id:ref,value:payment.payment_intent,verifiedPayment:true})
}else {if(data)delete data.verifiedPayment;ref=action==='read'?null:change(state,me,action,data)}
if(fresh||action!=='read'){
const result=await db.rpc('transfer_commit',{p_revision:row.revision,p_state:state})
if(result.error)throw Error('Could not save')
if(!result.data)continue
if(action==='checkout')return reply({redirect:state.rides.find((r:any)=>r.id===data.id).checkoutUrl})
if(['book','pay','allocate','dispatch','next','verify','refund','cancel'].includes(action))await notify(state.rides.find((r:any)=>r.id===ref),state).catch(()=>console.warn('Mail delivery failed'))
}
return reply({user:me,state:me.status==='Active'?view(state,me):{...initial(),people:[me]},ref})
}
return reply({error:'Retry this action.'})
}catch(e){return reply({error:e instanceof Error?e.message:'Request failed'})}
})
