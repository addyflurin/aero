import nodemailer from 'npm:nodemailer@8'
const env=(k:string)=>Deno.env.get(k)
async function stripe(path:string,params?:Record<string,string>,idem?:string){
if(!env('STRIPE_SECRET_KEY'))throw Error('Payment gateway is not configured')
const res=await fetch('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers:{Authorization:'Bearer '+env('STRIPE_SECRET_KEY'),'Content-Type':'application/x-www-form-urlencoded',...(idem?{'Idempotency-Key':idem}:{})},body:params?new URLSearchParams(params):undefined})
if(!res.ok)throw Error('Could not retrieve checkout')
return res.json()}
export async function checkout(r:any){
const site=env('APP_URL')
if(!site)throw Error('Set APP_URL first')
return stripe('checkout/sessions',{mode:'payment',client_reference_id:r.id,success_url:site+'/?receipt={CHECKOUT_SESSION_ID}',cancel_url:site+'/',expires_at:String(Math.floor((r.created+86400000)/1000)),'line_items[0][quantity]':'1','line_items[0][price_data][currency]':'usd','line_items[0][price_data][unit_amount]':String(Math.round(r.price*100)),'line_items[0][price_data][product_data][name]':'Airport transfer '+r.id},'transfer-'+r.id)}
export async function confirmPayment(token:string){
if(!/^cs_[a-zA-Z0-9_]+$/.test(token))throw Error('Invalid reference')
const session=await stripe('checkout/sessions/'+token)
if(session.payment_status!=='paid'||session.currency!=='usd')throw Error('Payment has not been verified')
return session}
export async function notify(r:any,s:any){
if(!env('SMTP_HOST')||!r)return
const port=Number(env('SMTP_PORT')||465)
const mail=nodemailer.createTransport({host:env('SMTP_HOST'),port,secure:port===465,requireTLS:true,auth:{user:env('SMTP_USER'),pass:env('SMTP_PASS')}})
const recipients=new Set(s.people.filter((p:any)=>[r.owner,r.driver,r.supplier].includes(p.id)&&p.status==='Active').map((p:any)=>p.email))
if(typeof r.email==='string'&&/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(r.email))recipients.add(r.email)
for(const to of recipients)await mail.sendMail({from:env('SMTP_USER'),to,subject:'AeroWay '+r.id+' · '+r.status,text:[r.id,r.status,r.from,r.to,r.date,r.back,r.price+' USD'].join('\n')})
}
