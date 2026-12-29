import {createClient} from 'npm:@supabase/supabase-js@2'
const enc=new TextEncoder()
function equal(a:string,b:string){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
Deno.serve(async req=>{
 if(req.method!=='POST')return new Response('Method not allowed',{status:405})
 const secret=Deno.env.get('STRIPE_WEBHOOK_SECRET')
 if(!secret)return new Response('Webhook not configured',{status:503})
 const raw=await req.text(),parts=(req.headers.get('stripe-signature')||'').split(','),ts=parts.find(p=>p.startsWith('t='))?.slice(2)
 if(!ts||Math.abs(Date.now()/1000-Number(ts))>300)return new Response('Invalid timestamp',{status:400})
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const sig=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(ts+'.'+raw)))).map(v=>v.toString(16).padStart(2,'0')).join('')
 if(!parts.some(p=>p.startsWith('v1=')&&equal(p.slice(3),sig)))return new Response('Invalid signature',{status:400})
 const e=JSON.parse(raw)
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.expired'].includes(e.type))return new Response('Ignored')
 const session=e.data.object,db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}})
 for(let i=0;i<5;i++){
 const {data:row,error}=await db.rpc('transfer_read')
 if(error)return new Response('Retry',{status:500})
 const s=row.payload,r=s.rides.find((x:any)=>x.id===session.client_reference_id&&x.session===session.id)
 if(!r)return new Response('Retry',{status:500})
 if(e.type==='checkout.session.expired'){
 if(r.paid||r.status!=='Unpaid')return new Response('Already handled')
 r.status='Cancelled'
 }else{
 if(session.payment_status!=='paid')return new Response('Awaiting payment')
 if(session.currency!=='usd'||session.amount_total!==Math.round(r.price*100))return new Response('Amount mismatch',{status:400})
 if(r.paid)return new Response('Already paid')
 r.paid=true;r.proof=session.payment_intent
 if(r.status==='Unpaid')r.status='Confirmed';else r.paymentIssue='Payment arrived after ride cancellation; review refund'
 }
 r.history.push(new Date().toISOString()+' · Stripe webhook · '+r.status)
 s.log.unshift({at:Date.now(),by:'Stripe',action:e.type,ref:r.id})
 const commit=await db.rpc('transfer_commit',{p_revision:row.revision,p_state:s})
 if(commit.data)return new Response('Recorded')
 if(commit.error)return new Response('Retry',{status:500})
 }
 return new Response('Retry',{status:503})
})
