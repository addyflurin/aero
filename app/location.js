'use client'
import {useState,useRef} from 'react'
export async function demoLookup(q){
 const res=await fetch('https://photon.komoot.io/api/?limit=6&q='+encodeURIComponent(q),{signal:AbortSignal.timeout(9000)})
 if(!res.ok)throw Error('Address search is temporarily unavailable')
 const data=await res.json()
 return data.features.map(({properties:p,geometry:g})=>({label:[p.name,[p.housenumber,p.street].filter(Boolean).join(' '),p.city||p.district,p.country].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(', '),lat:g.coordinates[1],lng:g.coordinates[0],country:p.countrycode||'',source:'OSM',id:p.osm_type+':'+p.osm_id}))
}
export function approxRoute(a,b){let r=x=>x*Math.PI/180,y=Math.sin(r(b.lat-a.lat)/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(r(b.lng-a.lng)/2)**2;let km=Math.round(6371*2*Math.asin(Math.min(1,Math.sqrt(y)))*1.3*10)/10;return {km,minutes:Math.max(5,Math.round(km*2.2)),estimated:true}}
export async function demoRoute(a,b){
 try{let x=await fetch('https://routing.openstreetmap.de/routed-car/route/v1/driving/'+[a.lng+','+a.lat,b.lng+','+b.lat].join(';')+'?overview=false',{signal:AbortSignal.timeout(8000)});if(!x.ok)throw Error();let d=await x.json(),r=d.routes?.[0];if(!r)throw Error();return {km:Math.round(r.distance/100)/10,minutes:Math.round(r.duration/60),estimated:false}}catch{return approxRoute(a,b)}
}
export function AddressSearch({label,value,onText,onSelect,onSearch,samples,selected}){
 let [open,O]=useState(false),[loading,L]=useState(false),[results,S]=useState([]),[error,E]=useState(''),ref=useRef(0),last=useRef(0)
 async function lookup(){if(value.trim().length<3)return E('Enter at least 3 characters.');if(Date.now()-last.current<1500)return;last.current=Date.now();let seq=++ref.current;L(true);E('');O(true);try{const rows=await onSearch(value);if(seq===ref.current){S(rows);if(!rows.length)E('No matches. Try a city or full address.')}}catch(e){if(seq===ref.current)E(e.message)}finally{if(seq===ref.current)L(false)}}
 return <div className="place"><label><span>{label}</span><div className="address-control"><input value={value} placeholder={label.includes('Pick')?'Airport or address':'Hotel or street address'} onFocus={()=>O(true)} onChange={e=>{ref.current++;L(false);S([]);E('');onText(e.target.value);O(true)}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();lookup()}if(e.key==='Escape')O(false)}}/><button title={'Search '+label} aria-label={'Search '+label} onClick={lookup}><i className={'fa-solid '+(selected?'fa-check':'fa-magnifying-glass')}/></button></div></label>{open&&<div className="pop address-pop"><div className="row"><small>{loading?'Searching addresses…':results.length?'Address results':'Search or select a popular location'}</small><button onClick={()=>O(false)} aria-label="Close suggestions">×</button></div>{error&&<small>{error}</small>}{(results.length?results:samples).map((p,i)=><button key={p.id||i} onClick={()=>{onSelect(p);O(false);S([])}}><i className="fa-solid fa-location-dot"/> {p.label}<small>{p.source==='Google'?'Google Maps':p.source==='OSM'?'OpenStreetMap':'Popular route'}</small></button>)}{!results.length&&<button onClick={lookup}>Search worldwide addresses</button>}{results.some(p=>p.source==='OSM')&&<small>© OpenStreetMap contributors · Photon</small>}{results.some(p=>p.source==='Google')&&<small>Google Maps</small>}</div>}</div>
}
