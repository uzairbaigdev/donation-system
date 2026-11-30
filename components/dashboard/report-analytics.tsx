import type { getMonthlyReports } from '@/lib/monthly-reports';
import { contributionShares } from '@/lib/report-analytics';
import ChartPanel from './chart-panel';
import { MoneyDonutChart, ChannelComparisonChart, CollectionTrendChart } from './charts';

export default function ReportAnalytics({data}:{data:Awaited<ReturnType<typeof getMonthlyReports>>}) {
 const isDemoAggregate=data.source?.name.startsWith('DEMO SAMPLE AGGREGATES')??false;
 const channels=isDemoAggregate?[{name:'Demo sample',value:data.totals.demo}]:[{name:'Public',value:data.totals.public},{name:'Branch',value:data.totals.branch}];
 return <div className="mb-6 grid min-w-0 items-start gap-5 xl:grid-cols-2">
  <ChartPanel title={isDemoAggregate?'Demo collection share':'Collection channel share'} description={isDemoAggregate?'The sample data does not provide a Public/Branch split.':'How the selected collections split between Public and Branch.'}><MoneyDonutChart data={channels} centerLabel="collections"/></ChartPanel>
  <ChartPanel title="City contribution" description="Top five cities and the remaining cities combined · selected filters."><MoneyDonutChart data={contributionShares(data.byCity)} centerLabel="collections"/></ChartPanel>
  <ChartPanel title={isDemoAggregate?'Illustrative demo costs':'Public operating cost mix'} description={isDemoAggregate?'Seeded example amounts, not accounting records.':'Fuel, salary and other available expense amounts · selected city and year.'}><MoneyDonutChart data={data.categories} centerLabel={isDemoAggregate?'demo costs':'public costs'}/></ChartPanel>
  <ChartPanel title={isDemoAggregate?'Demo collections over time':'Public vs Branch over time'} description={isDemoAggregate?'Verified seeded records; no channel split was supplied.':'Monthly reported collections · gaps mean no amount was supplied.'}>{isDemoAggregate?<CollectionTrendChart data={data.monthly} seriesLabel="Demo collections"/>:<ChannelComparisonChart data={data.monthly.map(month=>({...month,public:data.collections.some(row=>row.month===month.month&&row.channel==='public'&&row.amount_pkr!==null)?month.public:null,branch:data.collections.some(row=>row.month===month.month&&row.channel==='branch'&&row.amount_pkr!==null)?month.branch:null}))}/>}</ChartPanel>
 </div>;
}
