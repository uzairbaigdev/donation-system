import Link from 'next/link';
import {Suspense} from 'react';
import DashboardSkeleton from './dashboard-skeleton';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { getOperationsSession } from '@/lib/operations-auth';
import { getMonthlyReportOptions, getMonthlyReports, type MonthlyReportFilters, type ReportView } from '@/lib/monthly-reports';
import { formatPKR, getCollectionExplorerPage } from '@/lib/dashboard-data';
import PageHeading from './page-heading';
import MetricGrid from './metric-grid';
import HashScrollTarget from './hash-scroll-target';
import ChartPanel from './chart-panel';
import { BreakdownBarChart, CollectionTrendChart,CityCollectionBars } from './charts';
import RecordExplorer from './record-explorer';
import NetworkMap from './network-map';
import { getNetworkTree } from '@/lib/network-tree';
import { buildExpenseTrend } from '@/lib/expense-trend';
import AutoFilterForm from './auto-filter-form';
import ReportAnalytics from './report-analytics';
import {NetworkCitySelection,SelectedCityInventoryLink} from './network-city-selection';
import { formatCompactNumber } from '@/lib/number-format';
import CollectionCompetition from './collection-competition';
import { getCollectionCompetition } from '@/lib/collection-competition';
import { listActiveAssignedBranchIds } from '@/lib/admin-accounts';

export type ReportPageProps = { searchParams: Promise<MonthlyReportFilters> };
const fieldClass = 'h-10 rounded-lg border border-[#dce8dc] bg-white px-3 text-sm text-[#203526]';
const titles: Record<ReportView,string> = {overview:'Donation & Expense Overview',collections:'Monthly Collections',expenses:'Operational Cost',coverage:'Donation Box Map & Coverage',analytics:'Collection Analytics'};

export default function MonthlyReportPage(props:ReportPageProps&{view?:ReportView}) {
  return <Suspense fallback={<DashboardSkeleton/>}><MonthlyReportContent {...props}/></Suspense>;
}

async function MonthlyReportContent({searchParams,view='overview'}: ReportPageProps & { view?: ReportView }) {
  await connection();
  const session = await getOperationsSession();
  if(!session) redirect('/sign-in');
  if(session.role==='rider') redirect('/dashboard/rider');
  if(session.role!=='super_admin' && !session.cityId) return <PageHeading eyebrow="Monthly reports" title={titles[view]} description="A city assignment is required to view reports. Ask your Super Admin to assign your operating city."/>;
  const branchIds = session.role === 'city_manager' && session.cityId
    ? await listActiveAssignedBranchIds(session.userId, session.cityId)
    : undefined;
  const scope = { network:session.role==='super_admin',cityId:session.cityId,branchIds };
  const competition = view==='overview' && (session.role==='super_admin' || session.role==='admin' || session.role==='city_manager')
    ? await getCollectionCompetition(session, branchIds)
    : null;
  const options = await getMonthlyReportOptions(scope);
  const requested = await searchParams;
  const isUnfilteredSuperAdminOverview = view==='overview' && session.role==='super_admin';
  const isCityAdminOverview = view==='overview' && session.role==='admin';
  const showLiveCollectionSummaryBelowMetrics = (view==='overview'||view==='collections') && (session.role==='admin' || isUnfilteredSuperAdminOverview);
  const showSuperAdminCostRecords = session.role==='super_admin' && (view==='overview'||view==='collections');
  const showSuperAdminMapBelowFilters = view==='coverage' && session.role==='super_admin';
  const filters = isUnfilteredSuperAdminOverview
    ? {year:'all',city:'all',channel:'all'}
    : {year: typeof requested.year==='string' ? requested.year : options.years[0] || 'all',
      city:typeof requested.city==='string' ? requested.city : 'all', channel:typeof requested.channel==='string' ? requested.channel : 'all'};
  const data = await getMonthlyReports(filters,scope);
  const isDemoAggregate = data.source?.name.startsWith('DEMO SAMPLE AGGREGATES') ?? false;
  const liveCollections=view==='collections'
    ? await getCollectionExplorerPage({city:data.cityId||undefined,branchIds,page:1})
    : null;
  const base = session.role==='admin'?'/dashboard/admin':session.role==='city_manager'?'/dashboard/manager':'/dashboard';
  const cityName = scope.network ? options.cities.find(city=>city.city_id===data.cityId)?.city_name || 'All cities' : options.cities[0]?.city_name || 'Assigned city';
  const expenseTrend=buildExpenseTrend(data.monthly,data.year);
  const inventoryHref=`${base}/inventory?${new URLSearchParams({year:data.year,city:data.cityId||'all',channel:data.channel,...(data.latestMonth?{month:data.latestMonth}:{})})}`;
  const collectionRecordsHref = (channel:'all'|'public'|'branch',section:string) => `/dashboard/collections?${new URLSearchParams({year:'all',city:'all',channel})}#${section}`;
  const period = data.monthly.length ? `${data.monthly[0].month} to ${data.monthly.at(-1)!.month}` : 'No reports in this selection';
  const noData = view==='expenses' ? !data.expenses.length : view==='coverage' ? !data.latestBoxes.length && !data.staff.length : !data.collections.length && !data.monthly.some(month=>month.month===data.activeMonth) && !(view==='collections'&&Boolean(liveCollections?.totalRecords));
  const amountLabel = (rows: typeof data.collections,total: number) => rows.some(row=>row.amount_pkr!==null) ? formatPKR(total) : 'Not reported';
  const publicRows = data.collections.filter(row=>row.channel==='public');
  const branchRows = data.collections.filter(row=>row.channel==='branch');
  const demoRows = data.collections.filter(row=>row.channel==='demo');
  const tableRows = data.collections.map(row=>({...row,
    channel:row.source_sheet==='rider_verified_live'?'Verified Rider':row.channel==='public'?'Public':row.channel==='branch'?'Branch':'Demo sample',
    amount_state:row.source_value_state==='demo'?'Demo sample':row.source_value_state==='live_verified'?'Verified live':row.amount_pkr===null?'Not reported':'Reported'}));
  const publicCollectionRecords = tableRows.filter(row=>row.channel==='Public');
  const branchCollectionRecords = tableRows.filter(row=>row.channel==='Branch'||row.channel==='Verified Rider');
  const collectionRecordColumns = [{key:'report_id',label:'Report ID'},{key:'month',label:'Month'},{key:'city_name',label:'City'},{key:'channel',label:'Channel'},{key:'box_count',label:'Boxes'},{key:'amount_pkr',label:'Amount'},{key:'amount_state',label:'Amount status'}];
  const tree = view==='coverage' ? await getNetworkTree(scope,{cityId:scope.network?null:data.cityId,month:data.latestMonth,channel:data.channel,year:data.year,branchIds}) : null;
  const liveCollectionSummary = view!=='expenses'&&view!=='coverage'&&data.channel!=='public'&&data.channel!=='demo'&&(data.year==='all'||data.year===data.activeYear)
    ? <section aria-label="Verified Rider collections this month" className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#cfe2c9] bg-[#f1f8ee] px-5 py-4"><div><h2 className="text-sm font-bold text-[#203526]">Verified Rider collections - {data.activeMonth}</h2><p className="mt-1 text-xs text-[#657568]">Starts at zero on the 1st; only verified collections from non-demo boxes count. Updates from database records.</p></div><div className="text-right"><p className="text-2xl font-extrabold text-[#276431]">{formatPKR(data.liveMonthTotal)}</p><p className="text-xs text-[#657568]">{data.liveMonthCollections} verified {data.liveMonthCollections===1?'collection':'collections'}</p></div></section>
    : null;
  const content=<>
    <PageHeading eyebrow={`${cityName} · ${period}`} title={titles[view]} description={isDemoAggregate?'Demo aggregates from seeded operational records · Not actual financial reports.':'Imported monthly reports plus verified live Rider collections for the current month.'} actions={view==='coverage'?<SelectedCityInventoryLink href={inventoryHref} className="rounded-xl bg-[#276431] px-4 py-3 text-sm font-semibold text-white">Open box inventory →</SelectedCityInventoryLink>:undefined}/>
    {isDemoAggregate&&<div role="note" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold leading-6 text-amber-950">DEMO DATA — These figures are aggregates of seeded sample transactions and illustrative costs. They are not actual financial reports. Box and staff snapshots were not available and have not been estimated.</div>}
    {!isUnfilteredSuperAdminOverview && <AutoFilterForm path={base+({overview:'',collections:'/collections',expenses:'/finance',coverage:'/boxes',analytics:'/analytics'} as const)[view]} stateKey={JSON.stringify([data.year,data.cityId,data.channel])} className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl border border-[#e3ebe0] bg-white p-4">
      <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">Year<select name="year" defaultValue={data.year} className={fieldClass}><option value="all">All available years</option>{options.years.map(year=><option key={year}>{year}</option>)}</select></label>
      {scope.network && <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">City<select name="city" defaultValue={data.cityId || 'all'} className={fieldClass}><option value="all">All reporting cities</option>{options.cities.map(city=><option key={city.city_id} value={city.city_id}>{city.city_name}</option>)}</select></label>}
      {view!=='expenses' && <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">Collection channel<select name="channel" defaultValue={data.channel} className={fieldClass}><option value="all">All channels</option>{options.channels.map(channel=><option key={channel} value={channel}>{channel==='demo'?'Demo sample':channel==='public'?'Public':'Branch'}</option>)}</select></label>}
      <p className="ml-auto text-xs leading-5 text-[#657568]">{data.source ? `${isDemoAggregate?'Demo aggregates · not a workbook':'Source workbook'} · Imported ${data.source.importedAt.slice(0,10)}` : 'No import has been recorded'}</p>
    </AutoFilterForm>}
    {showSuperAdminMapBelowFilters&&tree&&<NetworkMap cities={tree} inventoryHref={inventoryHref} canEdit={session.role==='super_admin'||session.role==='admin'||session.role==='city_manager'} syncCityFilter={scope.network} initialCity={data.cityId||'all'}/>}
    {!showLiveCollectionSummaryBelowMetrics&&liveCollectionSummary}
    <details className="mb-5 rounded-xl border border-[#dce8dc] bg-[#f5faf2] px-4 py-3 text-xs leading-6 text-[#536455]"><summary className="cursor-pointer font-semibold">Source notes{data.totals.missingAmounts+data.totals.missingExpenses>0?` · ${data.totals.missingAmounts+data.totals.missingExpenses} unreported amounts`:''}</summary><div>
      {isDemoAggregate?'Collection totals include verified seeded transactions only. Expense categories come from explicitly illustrative development records. These demo aggregates are not reconciled financial reports.':'Amounts are in PKR. Blank cells and dashes remain unreported. Current-month Branch totals use verified Rider collections from non-demo boxes and replace the workbook Branch aggregate for the active month to avoid double-counting. Box counts and public staff are monthly snapshots. Expense data covers the public operation only.'}
      {data.totals.missingAmounts+data.totals.missingExpenses>0 && <span className="block font-semibold">Selected reports: {data.totals.missingAmounts} collection amounts and {data.totals.missingExpenses} expense amounts are not reported. Totals show available amounts.</span>}
    </div></details>
    {noData && view!=='coverage' && !tree?.some(city=>city.registeredBoxes>0) ? <section className="rounded-2xl border border-[#e3ebe0] bg-white p-8 text-center"><h2 className="text-lg font-bold">No source reports for this selection</h2><p className="mt-2 text-sm text-[#657568]">Choose another year or city. No figures have been estimated.</p></section> : <>
      {tree && !showSuperAdminMapBelowFilters && <NetworkMap cities={tree} inventoryHref={inventoryHref} canEdit={session.role==='super_admin'||session.role==='admin'||session.role==='city_manager'} syncCityFilter={scope.network} initialCity={data.cityId||'all'}/>}
      {view==='expenses' ? <MetricGrid items={[
        {label:isDemoAggregate?'Illustrative demo costs':'Operational cost',value:amountLabel(data.expenses,data.totals.expenses),note:isDemoAggregate?'Seeded sample amounts; not accounting records.':'Fuel, salary and other recorded operating expenses',icon:'cash',tone:'orange'},
        {label:'Expense categories',value:data.categories.length,note:isDemoAggregate?'Grouped from demo operational costs':'As supplied in the workbook',icon:'chart',tone:'blue'},
        {label:'Unreported expense amounts',value:data.totals.missingExpenses,note:'Blank or dash in source',icon:'alert',tone:'orange'},
        {label:'Reporting period',value:data.year==='all'?'All available years':data.year,note:period,icon:'clock',tone:'green'},
      ]}/> : view==='coverage' ? <MetricGrid items={[
        {label:'Latest reported box count',value:data.latestMonth ? data.latestBoxes.some(row=>row.box_count!==null)?formatCompactNumber(data.totals.boxes):'Not supplied':'—',note:`${data.latestMonth || 'No snapshot'} · ${data.totals.snapshotCities} cities · ${data.channel==='all'?'All channels':data.channel}`,icon:'box',tone:'blue'},
        {label:'Latest reported public staff',value:data.latestStaffMonth ? data.totals.staff:'—',note:`${data.latestStaffMonth || 'No snapshot'} · ${data.totals.staffCities} cities`,icon:'users',tone:'green'},
        {label:'Cities in collection reports',value:data.totals.cities,note:'Selected reporting period',icon:'location',tone:'purple'},
        {label:'Unreported box counts',value:data.totals.missingBoxes,note:'Latest selected-month snapshot',icon:'alert',tone:'orange'},
      ]}/> : view==='analytics' ? <MetricGrid items={[
        {label:'Reported collections',value:amountLabel(data.collections,data.totals.collection),note:'Available amounts in the selected scope',icon:'cash',tone:'green'},
        {label:'Leading city',value:data.byCity.find(city=>city.value!==null)?.name||'Not reported',note:data.byCity[0]?.value!=null?formatPKR(data.byCity[0].value):'No reported collection amount',icon:'location',tone:'blue'},
        {label:'Monthly average',value:data.monthly.some(month=>month.collections!==null)?formatPKR(data.totals.collection/data.monthly.filter(month=>month.collections!==null).length):'Not reported',note:'Across months with reported collections',icon:'chart',tone:'purple'},
        {label:'Amounts reported',value:`${Math.round((data.collections.length-data.totals.missingAmounts)/data.collections.length*100)}%`,note:`${data.collections.length-data.totals.missingAmounts} of ${data.collections.length} source collection rows`,icon:'check',tone:'green'},
      ]}/> : <MetricGrid items={isDemoAggregate?[
        {label:'Verified demo collections',value:amountLabel(demoRows,data.totals.demo),note:`${demoRows.length} monthly city aggregates · sample records only`,icon:'cash',tone:'green',href:isUnfilteredSuperAdminOverview?collectionRecordsHref('all','monthly-collection-records'):undefined},
        {label:'Public / Branch split',value:'Not supplied',note:'The sample transactions do not identify this reporting channel.',icon:'wallet',tone:'blue'},
        {label:'Illustrative demo costs',value:amountLabel(data.expenses,data.totals.expenses),note:'Seeded examples; not accounting records.',icon:'chart',tone:'orange',href:isUnfilteredSuperAdminOverview?collectionRecordsHref('all','operational-cost-records'):undefined},
        {label:'Reporting period',value:data.year==='all'?'All available years':data.year,note:period,icon:'clock',tone:'purple'},
      ]:[
        {label:'Reported collections',value:amountLabel(data.collections,data.totals.collection),note:`${data.collections.length} monthly rows · ${data.channel==='all'?'Public & Branch':data.channel}`,icon:'cash',tone:'green',href:isUnfilteredSuperAdminOverview?collectionRecordsHref('all','monthly-collection-records'):undefined},
        {label:'Public collections',value:data.channel==='branch'?'—':amountLabel(publicRows,data.totals.public),note:data.channel==='branch'?'Public channel excluded by filter':'Available reported amounts',icon:'wallet',tone:'blue',href:isUnfilteredSuperAdminOverview?collectionRecordsHref('public','public-collection-records'):undefined},
        {label:'Branch collections',value:data.channel==='public'?'—':amountLabel(branchRows,data.totals.branch),note:data.channel==='public'?'Branch channel excluded by filter':'Available reported amounts',icon:'box',tone:'purple',href:isUnfilteredSuperAdminOverview?collectionRecordsHref('branch','branch-collection-records'):undefined},
        {label:'Operational cost',value:amountLabel(data.expenses,data.totals.expenses),note:'Cost of running public collection operations',icon:'chart',tone:'orange',href:isUnfilteredSuperAdminOverview?collectionRecordsHref('all','operational-cost-records'):undefined},
      ]}/>}
      {showLiveCollectionSummaryBelowMetrics&&liveCollectionSummary}
      {session.role === 'city_manager' && <p role="note" className="mb-5 rounded-xl border border-[#dce8dc] bg-[#f8fbf6] px-4 py-3 text-sm leading-6 text-[#536455]">This view is restricted to your assigned branches. City-wide imported monthly totals and expenses are omitted because the source records do not identify a branch.</p>}
      {competition && !isUnfilteredSuperAdminOverview && !isCityAdminOverview && <CollectionCompetition data={competition} role={session.role as 'super_admin'|'admin'|'city_manager'}/>}
      {view==='analytics' && <ReportAnalytics data={data}/>}
      {view!=='coverage' && view!=='analytics' && <div className="mb-6 grid items-start gap-5 xl:grid-cols-2">
        <ChartPanel title={view==='expenses'?expenseTrend.title:'Monthly collections'} description={view==='expenses'?expenseTrend.description:`${period} - current Branch month reflects verified, non-demo Rider collections. Missing source months appear as gaps, not zero totals.`}>
          {view==='expenses'?<BreakdownBarChart data={expenseTrend.data} valueFormat="currency" height={260} periodAxis/>:<CollectionTrendChart data={data.monthly} height={280} seriesLabel="Reported collections"/>}
        </ChartPanel>
        <ChartPanel title={view==='expenses'?'Public expenses by category':'Reported collections by city'} description={view==='expenses'?'Available amounts for the selected reporting period.':`${data.byCity.length} cities · scroll to compare all reported amounts.`}>{view==='expenses'?<BreakdownBarChart data={data.categories} valueFormat="currency" horizontal height={Math.max(260,Math.min(480,data.categories.length*40))}/>:<CityCollectionBars data={data.byCity} height={280}/>}</ChartPanel>
      </div>}
      {view==='overview' && <div className="mb-6 grid gap-5 xl:grid-cols-2">
        <ChartPanel title={isDemoAggregate?'Demo collection aggregates':'Collection channels'} description={isDemoAggregate?'Verified demo aggregates; Public/Branch categories were not supplied.':isUnfilteredSuperAdminOverview?'All available years and cities; includes verified live Rider collections for the current month.':'Selected year and city; the channel filter applies.'}><BreakdownBarChart data={isDemoAggregate?[{name:'Demo sample',value:data.totals.demo}]:[{name:'Public',value:data.totals.public},{name:'Branch',value:data.totals.branch}]} valueFormat="currency" height={240}/></ChartPanel>
        <ChartPanel title="Latest monthly snapshots" description="Counts are from one reporting month and are never added across months."><dl className="grid grid-cols-2 gap-4"><div><dt className="text-sm text-[#657568]">Reported boxes · {data.latestMonth || 'No data'}</dt>        <dd className="mt-2 text-3xl font-bold">{data.latestBoxes.some(row=>row.box_count!==null)?formatCompactNumber(data.totals.boxes):'Not supplied'}</dd><p className="mt-2 text-xs text-[#657568]">{data.totals.snapshotCities} reporting cities · selected channel</p></div><div><dt className="text-sm text-[#657568]">Public staff · {data.latestStaffMonth || 'No data'}</dt><dd className="mt-2 text-3xl font-bold">{data.latestStaffMonth?data.totals.staff:'—'}</dd><p className="mt-2 text-xs text-[#657568]">{data.totals.staffCities} cities with staff reports</p></div></dl></ChartPanel>
      </div>}
      {isCityAdminOverview&&competition&&<CollectionCompetition data={competition} role="admin"/>}
      {!isUnfilteredSuperAdminOverview&&<details className="mb-6 rounded-2xl border border-[#e0e9db] bg-white p-4" open={view==='collections'||view==='expenses'}><summary className="mb-3 cursor-pointer text-sm font-bold text-[#4b6e3c]">Source records & history</summary>
      {view==='expenses' ? <RecordExplorer title={isDemoAggregate?'Illustrative demo cost aggregates':'Public expense reports'} description={isDemoAggregate?'Grouped from seeded example costs; these are not accounting records.':'Original monthly expense entries. A dash in the source remains unreported.'} records={data.expenses} columns={[{key:'report_id',label:'Report ID'},{key:'month',label:'Month'},{key:'city_name',label:'City'},{key:'expense_category',label:'Category'},{key:'amount_pkr',label:'Amount'},{key:'source_value_state',label:'Source value'}]} statusKey="expense_category" dateKey="" cities={options.cities} initialSortKey="month"/> : view==='coverage' ? <>
        <div className="mb-6"><RecordExplorer title={`Box counts · ${data.latestMonth || 'No snapshot'}`} description="Latest selected-month counts. These are aggregate counts, not individual registered boxes." records={data.latestBoxes} columns={[{key:'report_id',label:'Report ID'},{key:'city_name',label:'City'},{key:'channel',label:'Channel'},{key:'month',label:'Month'},{key:'box_count',label:'Boxes'}]} statusKey="channel" cities={options.cities} initialSortKey="month"/></div>
        <RecordExplorer title="Public staff history" description="Monthly headcounts supplied in Public_Staff; no employee identities are implied." records={data.staff} columns={[{key:'report_id',label:'Report ID'},{key:'month',label:'Month'},{key:'city_name',label:'City'},{key:'staff_count',label:'Staff'}]} cities={options.cities} initialSortKey="month"/>
      </> : <>
        <HashScrollTarget id="monthly-collection-records" className="scroll-mt-24"><RecordExplorer title={isDemoAggregate?'Verified demo collection aggregates':'Monthly collection records'} description={isDemoAggregate?'Aggregated from verified seeded records. Reporting channel and monthly box snapshots were not available.' : 'Imported Public and Branch collection rows and current-month verified Rider totals are labeled separately; demo boxes are excluded from live totals.'} records={tableRows} columns={[{key:'report_id',label:'Report ID'},{key:'month',label:'Month'},{key:'city_name',label:'City'},{key:'channel',label:'Channel'},{key:'box_count',label:'Boxes'},{key:'amount_pkr',label:'Amount'},{key:'amount_state',label:'Amount status'}]} statusKey="channel" cities={options.cities} initialSortKey="month"/></HashScrollTarget>
        {showSuperAdminCostRecords&&<div className="mt-6 grid gap-6"><HashScrollTarget id="public-collection-records" className="scroll-mt-24"><RecordExplorer title="Public collection records" description="Imported Public collection entries for the selected year and city; Branch and demo rows are excluded." records={publicCollectionRecords} columns={collectionRecordColumns} statusKey="channel" cities={options.cities} initialSortKey="month"/></HashScrollTarget><HashScrollTarget id="branch-collection-records" className="scroll-mt-24"><RecordExplorer title="Branch collection records" description="Imported Branch entries and current-month verified Rider collections. Verified Rider rows are labeled separately; demo boxes are excluded." records={branchCollectionRecords} columns={collectionRecordColumns} statusKey="channel" cities={options.cities} initialSortKey="month"/></HashScrollTarget><HashScrollTarget id="operational-cost-records" className="scroll-mt-24"><RecordExplorer title={isDemoAggregate?'Illustrative demo cost details':'Operational cost records'} description={isDemoAggregate?'Seeded example costs by month, city and category; these are not accounting records.':'Imported operating expenses by month, city and category, with source amounts clearly labeled.'} records={data.expenses} columns={[{key:'report_id',label:'Report ID'},{key:'month',label:'Month'},{key:'city_name',label:'City'},{key:'expense_category',label:'Category'},{key:'amount_pkr',label:'Amount'},{key:'source_value_state',label:'Source value'}]} statusKey="expense_category" dateKey="" cities={options.cities} initialSortKey="month"/></HashScrollTarget></div>}
        {view==='collections'&&liveCollections&&<div className="mt-6"><RecordExplorer title="Rider cash submissions" description="Select Verify on a collection to confirm its amount or flag it for review." records={liveCollections.records} totalRecords={liveCollections.totalRecords} columns={[{key:'collection_id',label:'Collection'},{key:'collection_date',label:'Date'},{key:'rider_name',label:'Rider'},{key:'box_id',label:'Box'},{key:'collection_amount_pkr',label:'Collected (PKR)'},{key:'collection_status',label:'Verification status'}]} statusKey="collection_status" dateKey="collection_date" cities={options.cities} initialSortKey="collection_date" allowCollectionReview={session.role==='super_admin'||session.role==='admin'||session.role==='city_manager'}/></div>}
      </>}
      </details>}
      {isUnfilteredSuperAdminOverview&&competition&&<CollectionCompetition data={competition} role="super_admin"/>}
    </>}
    <div className="mt-6 flex flex-wrap gap-4 text-sm font-semibold text-[#276431]"><Link href={`${base}/transactions`}>Individual collection register →</Link><SelectedCityInventoryLink href={inventoryHref}>Registered box inventory →</SelectedCityInventoryLink>{scope.network && <Link href="/dashboard/handovers">Cash handover register →</Link>}</div>
    {scope.network && view==='analytics' && <nav aria-label="Related records" className="mt-5 grid gap-3 sm:grid-cols-3">{[['/dashboard/operations','Field operations'],['/dashboard/partners','Partner directory'],['/dashboard/users','User directory']].map(([href,label])=><Link key={href} href={href} className="rounded-xl border border-[#dce8dc] bg-white p-4 text-sm font-semibold text-[#276431]">{label} →</Link>)}</nav>}
  </>;
  return view==='coverage'?<NetworkCitySelection key={JSON.stringify([data.year,data.cityId,data.channel])} initialCity={data.cityId||'all'}>{content}</NetworkCitySelection>:content;
}

