const env=(s:string)=>Deno.env.get(s)
const valid=(id:unknown)=>typeof id==='string'&&/^[a-zA-Z0-9_-]{2,200}$/.test(id)
async function google(url:string,mask:string,body?:unknown){
 const key=env('GOOGLE_MAPS_SERVER_KEY')
 if(!key)throw Error('Google Maps is not configured.')
 const r=await fetch(url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Goog-Api-Key':key,'X-Goog-FieldMask':mask},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)})
 if(!r.ok)throw Error('Maps service unavailable')
 return r.json()
}
export async function lookup(q:string){
 if(typeof q!=='string'||q.trim().length<3||q.length>150)throw Error('Enter a valid address')
 const r=await google('https://places.googleapis.com/v1/places:searchText','places.id,places.displayName,places.formattedAddress,places.location,places.addressComponents',{textQuery:q,pageSize:7})
 return (r.places||[]).map((p:any)=>({id:p.id,label:p.formattedAddress||p.displayName.text,lat:p.location.latitude,lng:p.location.longitude,country:p.addressComponents?.find((c:any)=>c.types.includes('country'))?.shortText||'',source:'Google'}))
}
export async function route(a:string,b:string){
 if(!valid(a)||!valid(b)||a===b)throw Error('Select two different map results')
 const r=await google('https://routes.googleapis.com/directions/v2:computeRoutes','routes.distanceMeters,routes.duration',{origin:{placeId:a},destination:{placeId:b},travelMode:'DRIVE',routingPreference:'TRAFFIC_UNAWARE'})
 const v=r.routes?.[0]
 if(!v||v.distanceMeters<=0||v.distanceMeters>500000)throw Error('Route not available or outside maximum transfer distance')
 return {km:Math.round(v.distanceMeters/100)/10,minutes:Math.ceil(parseFloat(v.duration)/60),estimated:false}
}
export async function placeDetails(id:string){
 if(!valid(id))throw Error('Invalid place')
 const p=await google('https://places.googleapis.com/v1/places/'+id,'id,displayName,formattedAddress,location,addressComponents')
 return {id:p.id,label:p.formattedAddress||p.displayName.text,lat:p.location.latitude,lng:p.location.longitude,country:p.addressComponents?.find((c:any)=>c.types.includes('country'))?.shortText||'',source:'Google'}
}
