import Link from 'next/link';
import type {getInventoryReports} from '@/lib/inventory-reports';
import {formatPKR} from '@/lib/dashboard-data';
import AutoFilterForm from './auto-filter-form';
import MetricGrid from './metric-grid';
import RecordExplorer from './record-explorer';
import { formatCompactNumber } from '@/lib/number-format';
export default function ReportedBoxInventory({data,options,base,network}:{data:Awaited<ReturnType<typeof getInventoryReports>>['data'];options:Awaited<ReturnType<typeof getInventoryReports>>['options'];base:string;network:boolean}){
 const count=(channel:string)=>{const rows=data.latestBoxes.filter(row=>channel==='all'||row.channel===channel);return rows.some(row=>row.box_count!==null)?formatCompactNumber(rows.reduce((sum,row)=>sum+Number(row.box_count??0),0)):'—';};
 const query=new URLSearchParams({year:data.year,city:data.cityId||'all',channel:data.channel});
 if(data.latestMonth)query.set('month',data.latestMonth);
 const field='h-10 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm';
 const collection=data.collections.some(row=>row.amount_pkr!==null)?formatPKR(data.totals.collection):'Not reported';
 return <section aria-label="Reported box inventory" className="mb-8">
  <AutoFilterForm path={`${base}/inventory`} stateKey={query.toString()} className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-[#dce8dc] bg-white p-4"><input type="hidden" name="month" value={data.latestMonth||''}/><label className="grid gap-1.5 text-xs font-semibold">Year<select name="year" defaultValue={data.year} className={field}><option value="all">All available years</option>{options.years.map(year=><option key={year}>{year}</option>)}</select></label>{network&&<label className="grid gap-1.5 text-xs font-semibold">City<select name="city" defaultValue={data.cityId||'all'} className={field}><option value="all">All reporting cities</option>{options.cities.map(city=><option key={city.city_id} value={city.city_id}>{city.city_name}</option>)}</select></label>}<label className="grid gap-1.5 text-xs font-semibold">Collection channel<select name="channel" defaultValue={data.channel} className={field}><option value="all">Public &amp; Branch</option><option value="public">Public</option><option value="branch">Branch</option></select></label><Link href={`${base}/boxes?${query}`} className="ml-auto rounded-xl bg-[#edf5e7] px-4 py-3 text-sm font-semibold text-[#276431]">Network map →</Link></AutoFilterForm>
  <h2 className="mb-1 text-xl font-bold text-[#203526]">Reported box inventory</h2><p className="mb-5 text-sm text-[#718073]">{data.latestMonth||'No snapshot'} · Same monthly source counts as the network map. These aggregate counts do not contain individual box IDs, locations or statuses.</p>
  <MetricGrid items={[{label:'Reported collection',value:collection,note:`${data.year==='all'?'All available years':data.year} · selected city and channel`,icon:'cash',tone:'green'},{label:'Reported boxes',value:count('all'),note:`${data.latestMonth||'No snapshot'} · selected city and channel`,icon:'box',tone:'green'},{label:'Public boxes',value:count('public'),note:data.channel==='branch'?'Excluded by channel filter':'Latest selected-month snapshot',icon:'wallet',tone:'blue'},{label:'Branch boxes',value:count('branch'),note:data.channel==='public'?'Excluded by channel filter':'Latest selected-month snapshot',icon:'box',tone:'purple'}]}/>
  <RecordExplorer title="Reported box counts" description="Database records imported from Excel. Expand a row for source sheet and row details." records={data.latestBoxes} columns={[{key:'report_id',label:'Report ID'},{key:'city_name',label:'City'},{key:'month',label:'Snapshot month'},{key:'channel',label:'Channel'},{key:'box_count',label:'Reported boxes'},{key:'amount_pkr',label:'Snapshot collection (PKR)'}]} cities={options.cities} statusKey="channel" dateKey="" initialSortKey="city_name"/>
 </section>;
}
