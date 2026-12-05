import assert from 'node:assert/strict';
import React,{act} from 'react';
import {renderToString} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {createJiti} from 'jiti';
const jiti=createJiti(import.meta.url,{jsx:{runtime:'automatic'},tsconfigPaths:true});
const {default:RankingBoard}=await jiti.import('../components/dashboard/ranking-board.tsx');
const {MetricCard}=await jiti.import('../components/dashboard/metric-grid.tsx');
const {default:HashScrollTarget}=await jiti.import('../components/dashboard/hash-scroll-target.tsx');
const {default:NetworkTree}=await jiti.import('../components/dashboard/network-tree.tsx');
const {NetworkCitySelection,SelectedCityInventoryLink}=await jiti.import('../components/dashboard/network-city-selection.tsx');
const {buildNetworkLayout}=await jiti.import('../lib/network-layout.ts');
const {getPublicPartnerLeaderboard}=await jiti.import('../lib/partner-leaderboard.ts');
const metricHref='/dashboard/collections?year=all&city=all&channel=public#public-collection-records';
const linkedMetric=new JSDOM(renderToString(React.createElement(MetricCard,{label:'Public collections',value:'Rs 1,000',href:metricHref})));
assert.equal(linkedMetric.window.document.querySelector('a')?.getAttribute('href'),metricHref);
assert.equal(linkedMetric.window.document.querySelector('a article p')?.textContent,'Public collections');
linkedMetric.window.close();
const staticMetric=new JSDOM(renderToString(React.createElement(MetricCard,{label:'Public collections',value:'Rs 1,000'})));
assert.equal(staticMetric.window.document.querySelector('a'),null);
staticMetric.window.close();
console.log('PASS metric cards link to detail targets only when configured');
const partnerData={cities:[],partners:[{partner_id:'P1',partner_name:'Company A'},{partner_id:'P2',partner_name:'Company B'},{partner_id:'P3',partner_name:'Company C'}],donationBoxes:[{box_id:'A1',partner_id:'P1',city_id:'K'},{box_id:'A2',partner_id:'P1',city_id:'L'},{box_id:'B1',partner_id:'P2',city_id:'K'}],collections:[
{box_id:'A1',partner_id:'P1',collection_status:'Verified',collection_amount_pkr:100},
{box_id:'A2',partner_id:'P1',collection_status:'Verified',collection_amount_pkr:200},
{box_id:'A2',partner_id:null,collection_status:'Verified',collection_amount_pkr:50},
{box_id:'B1',partner_id:'P2',collection_status:'Verified',collection_amount_pkr:400},
{box_id:'A1',partner_id:'P2',collection_status:'Verified',collection_amount_pkr:20},
{box_id:'A1',partner_id:'P1',collection_status:'Pending Verification',collection_amount_pkr:900},
{box_id:'UNKNOWN',partner_id:null,collection_status:'Verified',collection_amount_pkr:999}]};
const partners=getPublicPartnerLeaderboard(partnerData);
assert.deepEqual(partners.map(partner=>[partner.partnerName,partner.installedBoxes,partner.verifiedFunds,partner.rank]),[['Company B',1,420,1],['Company A',2,350,2],['Company C',0,0,3]]);
assert.deepEqual(getPublicPartnerLeaderboard({cities:[],partners:[],collections:[],donationBoxes:[]}),[]);
console.log('PASS partner ranking combines boxes across locations/cities, preserves recorded attribution and excludes unpublished/unlinked amounts');
const entries=[{name:'Karachi',value:400},{name:'Lahore',value:300},{name:'Multan',value:200},{name:'Hyderabad',value:100},{name:'Unreported',value:null}];
const ranking=new JSDOM(renderToString(React.createElement(RankingBoard,{entries})));
assert.deepEqual([...ranking.window.document.querySelector('[aria-label="Winners podium"]').querySelectorAll('b')].map(el=>el.textContent),['Lahore','Karachi','Multan']);
assert.equal(ranking.window.document.querySelector('ol li > span').textContent,'01');
assert.equal(ranking.window.document.querySelector('ol b').textContent,'Karachi');
assert.ok(ranking.window.document.body.textContent.includes('1 entries have no amount to rank this period.'));
ranking.window.close();
const extendedEntries=Array.from({length:12},(_,index)=>({name:`City ${index+1}`,value:120-index}));
const extendedRanking=new JSDOM(renderToString(React.createElement(RankingBoard,{entries:extendedEntries,maxVisibleEntries:10})));
assert.equal(extendedRanking.window.document.querySelectorAll('ol li').length,10);
assert.ok(extendedRanking.window.document.body.textContent.includes('Read more (2 more)'));
extendedRanking.window.close();
const mixedEntries=[...extendedEntries.slice(0,8),...Array.from({length:5},(_,index)=>({name:`Awaiting ${index+1}`,value:null}))];
const mixedRanking=new JSDOM(renderToString(React.createElement(RankingBoard,{entries:mixedEntries,maxVisibleEntries:10})));
assert.equal(mixedRanking.window.document.querySelectorAll('ol li').length,10);
assert.ok(mixedRanking.window.document.body.textContent.includes('Read more (3 more)'));
mixedRanking.window.close();
assert.ok(!renderToString(React.createElement(RankingBoard,{entries:[]})).includes('NaN'));
assert.ok(renderToString(React.createElement(RankingBoard,{entries:[entries[0]]})).includes('Champion'));
console.log('PASS podium order, remaining ranks, missing amounts and one/zero entry states');
const cities=[{id:'K',name:'Karachi',reportedBoxes:15,month:'2026-09',registeredBoxes:2,areas:[{name:'Gulshan',boxes:[{id:'B1',qr:'QR1',status:'Active',location:'Shop 1',rider:'Rider One'}]},{name:'Saddar',boxes:[{id:'B2',qr:'QR2',status:'Damaged',location:'Shop 2',rider:null}]}]},{id:'L',name:'Lahore',reportedBoxes:20,month:'2026-09',registeredBoxes:0,areas:[]}];
const layout=buildNetworkLayout(cities[0],cities[0].areas);assert.equal(layout.nodes.length,5);assert.equal(layout.edges.length,4);
for(const edge of layout.edges){const parent=layout.nodes.find(node=>node.id===edge.from),child=layout.nodes.find(node=>node.id===edge.to);assert.ok(Math.abs(Math.hypot(edge.x1-parent.x,edge.y1-parent.y)-parent.radius)<.001);assert.ok(Math.abs(Math.hypot(edge.x2-child.x,edge.y2-child.y)-child.radius)<.001);}
for(const left of layout.nodes)for(const right of layout.nodes)if(left.id!==right.id&&left.y===right.y)assert.ok(Math.abs(left.x-right.x)>left.radius+right.radius);
const inventoryHref='/dashboard/inventory?year=2026&channel=public&month=2026-09';
const view=()=>React.createElement(NetworkCitySelection,{initialCity:'K'},React.createElement(React.Fragment,null,
 React.createElement(SelectedCityInventoryLink,{href:inventoryHref,className:'inventory-header-link'},'Open box inventory'),
 React.createElement(NetworkTree,{cities,inventoryHref}),
 React.createElement(SelectedCityInventoryLink,{href:inventoryHref,className:'inventory-footer-link'},'Registered box inventory')));
const dom=new JSDOM(`<div id="root">${renderToString(view())}</div>`,{url:'http://localhost/',pretendToBeVisual:true});
globalThis.window=dom.window;globalThis.self=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Event=dom.window.Event;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const {createRoot,hydrateRoot}=await import('react-dom/client');let root;const errors=[];
const rankingView=React.createElement(RankingBoard,{entries:mixedEntries,maxVisibleEntries:10});
const rankingContainer=document.createElement('div');rankingContainer.innerHTML=renderToString(rankingView);document.body.appendChild(rankingContainer);let rankingRoot;
try {
 await act(async()=>{rankingRoot=hydrateRoot(rankingContainer,rankingView,{onRecoverableError:error=>errors.push(error)});});
 assert.equal(rankingContainer.querySelectorAll('ol li').length,10);
 const readMore=rankingContainer.querySelector('button[aria-expanded="false"]');assert.ok(readMore);await act(async()=>readMore.click());
 assert.equal(rankingContainer.querySelectorAll('ol li').length,13);assert.equal(rankingContainer.querySelector('button[aria-expanded="true"]').textContent,'Show less');
 await act(async()=>rankingContainer.querySelector('button[aria-expanded="true"]').click());assert.equal(rankingContainer.querySelectorAll('ol li').length,10);
 console.log('PASS ranking board shows top 10 with accessible read-more expansion and collapse');
 await act(async()=>{root=hydrateRoot(document.getElementById('root'),view(),{onRecoverableError:error=>errors.push(error)});});
 assert.equal(document.querySelector('[aria-label="Selected node details"] h3').textContent,'Karachi');assert.equal(document.querySelectorAll('[data-tree-node="area"]').length,2);assert.equal(document.querySelectorAll('[data-tree-node="box"]').length,2);assert.equal(document.querySelectorAll('[data-tree-edge]').length,4);
 assert.equal(new URL(document.querySelector('[aria-label="Selected node details"] a').href).searchParams.get('city'),'K');
 for(const link of document.querySelectorAll('a'))assert.equal(new URL(link.href).searchParams.get('city'),'K');
 await act(async()=>document.querySelector('[data-node-id="box:B1"]').click());assert.ok(document.querySelector('[aria-label="Selected node details"]').textContent.includes('Rider One'));assert.ok(document.querySelector('[aria-label="Selected node details"]').textContent.includes('QR1'));
 await act(async()=>document.querySelector('[data-node-id="area:Gulshan"]').click());
 const collapse=[...document.querySelectorAll('button')].find(button=>button.textContent==='Collapse boxes');await act(async()=>collapse.click());assert.equal(document.querySelectorAll('[data-tree-node="box"]').length,1);
 const expand=[...document.querySelectorAll('button')].find(button=>button.textContent==='Expand boxes');await act(async()=>expand.click());assert.equal(document.querySelectorAll('[data-tree-node="box"]').length,2);
 await act(async()=>document.querySelector('[aria-label="Zoom in tree"]').click());assert.ok(document.body.textContent.includes('115%'));
 const diagram=document.querySelector('[aria-label="Karachi tree diagram, scroll to explore"]');Object.defineProperty(diagram,'clientWidth',{configurable:true,value:400});await act(async()=>[...document.querySelectorAll('button')].find(button=>button.textContent==='Fit tree').click());assert.ok(document.body.textContent.includes(String(Math.round((400-48)/layout.width*100))+'%'));
 const cityButtons=[...document.querySelector('[aria-label="Choose city"]').querySelectorAll('button')];await act(async()=>cityButtons[1].click());
 assert.equal(document.querySelector('[aria-label="Selected node details"] h3').textContent,'Lahore');assert.equal(document.querySelectorAll('[data-tree-node="box"]').length,0);assert.ok(document.body.textContent.includes('Area details not supplied'));
 assert.equal(new URL(document.querySelector('[aria-label="Selected node details"] a').href).searchParams.get('city'),'L');
 for(const link of document.querySelectorAll('a')){const params=new URL(link.href).searchParams;assert.equal(params.get('city'),'L');assert.equal(params.get('year'),'2026');assert.equal(params.get('channel'),'public');assert.equal(params.get('month'),'2026-09');}
 assert.deepEqual(errors,[]);console.log('PASS circular tree/edges, node details, collapse/expand, zoom, city switching, missing-area state and hydration');
 const reportedCity={id:'F',name:'Faisalabad',reportedBoxes:8878,registeredBoxes:0,month:'2026-09',reportingYear:'2026',reportedCollection:160965499,areas:[],reports:[{channel:'public',amount:150000000,boxes:8000,records:9},{channel:'branch',amount:10965499,boxes:878,records:9}]};
 await act(async()=>root.render(React.createElement(NetworkTree,{cities:[reportedCity]})));
 assert.ok(document.body.textContent.includes('Area names and individual box IDs not supplied'));assert.ok(!document.querySelector('[aria-label="Selected node details"]').textContent.includes('0 areas'));assert.ok(!document.querySelector('[aria-label="Selected node details"]').textContent.includes('0 registered boxes'));
 assert.equal(document.querySelectorAll('[data-tree-node="channel"]').length,2);assert.equal(document.querySelectorAll('[data-tree-node="summary"]').length,2);assert.equal(document.querySelectorAll('[data-tree-node="box"]').length,0);assert.ok(!document.body.textContent.includes('No registered area branches'));assert.ok(document.body.textContent.includes('PKR 161M'));assert.ok(document.querySelector('[data-node-id="city"]').textContent.includes('8.9K reported boxes'));
 await act(async()=>document.querySelector('[data-node-id="channel:public"]').click());assert.ok(document.querySelector('[aria-label="Selected node details"]').textContent.includes('PKR 150M'));assert.ok(document.querySelector('[aria-label="Selected node details"]').textContent.includes('Individual area names, box IDs'));
 assert.deepEqual(errors,[]);console.log('PASS imported city money and channel/box-count branches render with zero registered boxes, without fabricated box IDs');

 dom.reconfigure({url:'http://localhost/dashboard/collections#public-collection-records'});
 const hashScrollCalls=[];
 dom.window.scrollTo=function(options){hashScrollCalls.push(options);};
 const hashTargetContainer=document.createElement('div');document.body.appendChild(hashTargetContainer);
 const hashTargetRoot=createRoot(hashTargetContainer);
 await act(async()=>hashTargetRoot.render(React.createElement(HashScrollTarget,{id:'public-collection-records',className:'scroll-mt-24'},React.createElement('h2',null,'Public collection records'))));
 await act(async()=>new Promise(resolve=>setTimeout(resolve,25)));
 assert.equal(hashScrollCalls.length,1);assert.deepEqual(hashScrollCalls[0],{left:0,top:0,behavior:'instant'});
 assert.equal(document.activeElement.id,'public-collection-records');
 await act(async()=>hashTargetRoot.unmount());
 console.log('PASS matching hash waits for target mount, focuses it, and scrolls it into view');
}finally{if(rankingRoot)await act(async()=>rankingRoot.unmount());if(root)await act(async()=>root.unmount());dom.window.close();}
