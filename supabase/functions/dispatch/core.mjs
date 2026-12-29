export const cities=[
['Dubai','United Arab Emirates','Dubai International Airport (DXB)','Downtown Dubai','Dubai Marina','Palm Jumeirah','Business Bay'],
['Abu Dhabi','United Arab Emirates','Zayed International Airport (AUH)','Yas Island','Saadiyat Island','Corniche'],
['Singapore','Singapore','Changi Airport (SIN)','Marina Bay','Sentosa','Orchard Road'],
['Bangkok','Thailand','Suvarnabhumi Airport (BKK)','Sukhumvit','Siam','Silom'],
['Kuala Lumpur','Malaysia','Kuala Lumpur International (KUL)','Bukit Bintang','KLCC','Bangsar'],
['Bali','Indonesia','Ngurah Rai Airport (DPS)','Seminyak','Canggu','Ubud']]
export const cars=[['Standard sedan',3,3,1],['Executive sedan',3,3,1.65],['Family SUV',5,5,1.8],['Private van',8,8,2.25]]
export const initial=()=>({rides:[],people:[],tickets:[],rates:[42,45,39,29,33,27],commission:10,share:75,baseFare:15,perKm:1.15,minFare:25,log:[],vehicles:[]})
export function fare(s,b){return Math.round((b.route?Math.max(s.minFare||25,(s.baseFare||15)+b.route.km*(s.perKm||1.15)):s.rates[b.city])*cars[b.car][3]*(b.back?2:1)*100)/100}
export function requireOk(ok,msg='Action unavailable'){if(!ok)throw Error(msg)}
export function view(s,u){
const admin=u.role==='Admin', mine=r=>admin||r.owner===u.id||r.supplier===u.id||r.driver===u.id
return {...s,vehicles:(s.vehicles||[]).filter(v=>admin||v.supplier===u.id),rides:s.rides.filter(mine).map(r=>({...r,agencySettled:admin||r.owner===u.id?r.agencySettled:undefined,settled:admin||r.supplier===u.id?r.settled:undefined,commission:admin||r.owner===u.id?r.commission:0,share:admin||r.supplier===u.id?r.share:0,fine:admin||r.supplier===u.id?r.fine:0,session:undefined,checkoutUrl:undefined,proof:admin||r.owner===u.id?r.proof:undefined,phone:r.driver||admin||r.owner===u.id?r.phone:'',email:admin||r.owner===u.id?r.email:''})),people:s.people.filter(p=>admin||p.id===u.id||p.parent===u.id||s.rides.some(r=>mine(r)&&[r.driver,r.supplier].includes(p.id))).map(p=>admin||p.id===u.id?p:{parent:p.parent,id:p.id,name:p.name,role:p.role,status:p.status,vehicle:p.vehicle,phone:p.phone}),tickets:s.tickets.filter(t=>admin||t.owner===u.id),log:admin?s.log:[]}}
export function change(s,u,a,d={},demo=false){
const now=Date.now(),id=()=>crypto.randomUUID().slice(0,8).toUpperCase(),admin=u.role==='Admin',r=s.rides.find(o=>o.id===d.id),p=s.people.find(o=>o.id===d.value),check=requireOk
check(u.status==='Active','Account approval required')
for(const b of s.rides)if(b.status==='Unpaid'&&!b.session&&now-b.created>=86400000)b.status='Cancelled'
let ref=d.id
if(a==='book'){
check(['Agency','Customer','Admin'].includes(u.role))
const c=cities[d.city],v=cars[d.car]
check(v&&d.from!==d.to&&(d.route?((demo||d.verifiedRoute===true)&&Number.isFinite(d.route.km)&&d.route.km>0&&d.route.km<=500&&d.fromPlace?.id&&d.toPlace?.id):c&&c.slice(2).includes(d.from)&&c.slice(2).includes(d.to)&&[d.from,d.to].includes(c[2])),'Select a valid route')
check([d.adults,d.children,d.infants,d.bags,d.hand,d.small].every(n=>Number.isInteger(n)&&n>=0&&n<=20)&&d.adults>0&&d.adults+d.children+d.infants<=v[1]&&d.bags<=v[2],'Check passengers and luggage capacity')
check(['name','phone','email','date','from','to'].every(k=>typeof d[k]==='string')&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.date)&&['notes','flight','back','baby','pet'].every(k=>d[k]==null||typeof d[k]==='string'),'Invalid booking fields')
check(d.name?.trim()&&d.email&&d.phone&&Date.parse(d.date)>0&&(!d.back||Date.parse(d.back)>Date.parse(d.date)),'Check passenger and journey details')
if(!demo&&d.verifiedRoute)check(Number.isFinite(d.expectedPrice)&&Math.abs(d.expectedPrice-fare(s,d))<0.01,'Fare changed. Search rides again before booking.');ref='AW-'+id()
let b={};for(let k of 'city from to date back car name email phone flight notes adults children infants bags hand small baby pet route fromPlace toPlace'.split(' '))b[k]=d[k]
s.rides.unshift({...b,id:ref,owner:u.id,channel:u.role,created:now,price:fare(s,b),status:'Unpaid',paid:false,commission:u.role==='Agency'?(u.commission??s.commission):0,share:s.share,fine:0,history:['Booking received']})
}else if(a==='support'){check(typeof d.message==='string'&&d.message.trim()&&d.message.length<=2000&&['Ride query','Failed ride investigation','Legal and payments'].includes(d.topic));if(d.ref)check(s.rides.some(r=>r.id===d.ref&&(admin||r.owner===u.id||r.supplier===u.id||r.driver===u.id)),'Unknown booking reference');s.tickets.unshift({id:id(),owner:u.id,topic:d.topic,message:d.message,ref:d.ref,status:'Open',created:now})}
else if(a==='answer'){let t=s.tickets.find(x=>x.id===d.id);check(admin&&t&&d.value);check(typeof d.value==='string'&&d.value.length<=2000);t.reply=d.value;t.status='Answered'}
else if(a==='ticketClose'){let t=s.tickets.find(x=>x.id===d.id);check(t&&(admin||t.owner===u.id));t.status='Closed'}
else if(a==='vehicle'){check(u.role==='Supplier'&&typeof d.plate==='string'&&d.plate.trim()&&typeof d.model==='string'&&d.model.trim()&&cars[+d.category]);s.vehicles ||= [];check(!s.vehicles.some(v=>v.supplier===u.id&&v.plate.toLowerCase()===d.plate.toLowerCase()),'Vehicle already registered');s.vehicles.push({id:id(),supplier:u.id,plate:d.plate,model:d.model,category:+d.category,status:'Pending'})}
else if(a==='vehicleApprove'){const v=(s.vehicles||[]).find(x=>x.id===d.id);check(admin&&v&&['Active','Rejected','Suspended'].includes(d.status));v.status=d.status}
else if(a==='account'){check(admin&&p&&p.id!==u.id&&['Active','Suspended','Rejected'].includes(d.status));p.status=d.status}
else if(a==='pricing'){check(admin&&d.rates.length===cities.length&&d.rates.every(n=>n>0&&n<10000)&&d.commission>=0&&d.share>=0&&d.commission+d.share<=100);check([d.baseFare,d.perKm,d.minFare].every(n=>Number.isFinite(n)&&n>0&&n<=10000),'Invalid distance pricing');Object.assign(s,{rates:d.rates,commission:d.commission,share:d.share,baseFare:d.baseFare,perKm:d.perKm,minFare:d.minFare})}
else if(a==='agreement'){check(admin&&p&&['Agency','Supplier'].includes(p.role)&&Number.isFinite(+d.percent)&&+d.percent>=0&&+d.percent<=100);if(p.role==='Agency')p.commission=+d.percent;else p.share=+d.percent}
else if(a==='profile'){check(d.name.trim()&&d.phone);Object.assign(u,{name:d.name,phone:d.phone,vehicle:d.vehicle});if(!admin&&!['Customer'].includes(u.role))u.status='Pending'}
else if(a==='driverRequest'){check(u.role==='Supplier'&&p?.role==='Driver'&&p.parent===u.id);p.status='Pending'}
else{
check(r)
const supplier=u.role==='Supplier'&&r.supplier===u.id,driver=u.role==='Driver'&&r.driver===u.id
switch(a){
case 'pay':check((admin||demo&&r.owner===u.id)&&r.status==='Unpaid'&&(now-r.created<86400000||d.verifiedPayment===true)&&d.value?.trim());r.paid=true;r.proof=d.value;r.status='Confirmed';break
case 'allocate':check(admin&&r.status==='Confirmed'&&p?.role==='Supplier'&&p.status==='Active');check((p.share??s.share)+r.commission<=100,'Supplier share and commission exceed fare');r.supplier=p.id;r.share=p.share??s.share;r.status='Assigned';break
case 'accept':case 'decline':check(supplier&&r.status==='Assigned');if(a==='decline'){r.rejected=r.supplier;r.supplier=null;r.status='Confirmed'}else r.status='Accepted';break
case 'dispatch':check(supplier&&r.status==='Accepted'&&p?.role==='Driver'&&p.status==='Active'&&p.parent===u.id);if(d.vehicle){let v=(s.vehicles||[]).find(x=>x.id===d.vehicle);check(v?.supplier===u.id&&v.status==='Active'&&v.category>=r.car,'Select approved vehicle');r.vehicle={model:v.model,plate:v.plate,category:v.category}}r.driver=p.id;r.status='Scheduled';break
case 'next':{let next={Scheduled:'En route','En route':'Arrived',Arrived:'On board','On board':'Completed'};check(driver&&next[r.status]);r.status=next[r.status];if(r.status==='Completed'){delete r.gps;if(r.back&&!r.returnLeg){r.outboundCompleted=now;r.returnLeg=true;r.status='Scheduled';r.history.push('Outbound completed · return scheduled')}}break}
case 'gps':check(driver&&['En route','Arrived','On board'].includes(r.status));check(!d.value||Number.isFinite(d.value.lat)&&Number.isFinite(d.value.lng)&&Math.abs(d.value.lat)<=90&&Math.abs(d.value.lng)<=180,'Invalid coordinates');r.gps=d.value?{lat:+d.value.lat,lng:+d.value.lng,at:now}:null;return
case 'fail':check(driver&&!['Cancelled','Completed','Failed'].includes(r.status)&&d.value);r.status='Failed';r.reason=d.value;delete r.gps;break
case 'cancel':check((admin||r.owner===u.id)&&['Unpaid','Confirmed','Assigned','Accepted','Scheduled'].includes(r.status));if(admin)r.status='Cancelled';else r.request=true;break
case 'keep':check(admin);r.request=false;break
case 'refund':check(admin&&r.paid&&['Failed','Cancelled'].includes(r.status)&&d.value);r.refund=d.value;break
case 'fine':check(admin&&+d.value>=0&&+d.value<=r.price*r.share/100&&!r.settled);r.fine=+d.value;r.approved=false;break
case 'approve':case 'settle':check(admin&&r.status==='Completed'&&!r.settled);if(a==='approve')r.approved=true;else{check(r.approved&&d.value);r.settled=d.value}break
case 'agencySettle':check(admin&&r.status==='Completed'&&r.commission>0&&r.approved&&!r.agencySettled&&typeof d.value==='string'&&d.value.trim());r.agencySettled=d.value;break
default:throw Error('Unknown action')}
r.history.push(new Date().toISOString()+' · '+a+' · '+r.status)}
s.log.unshift({at:now,by:u.name,action:a,ref:ref||d.value||''});return ref}
