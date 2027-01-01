// Year-end snapshots. 1866 is the handoff to the Canadian territorial
// series, not a closing date. Coordinates identify the vicinity of each
// documented site, never a surveyed perimeter. Separate moves share an ID.
const nw='North West Company',bay='Hudson’s Bay Company';
const merged=y=>y<1821?nw:bay;
const parks=id=>'https://www.pc.gc.ca/apps/DFHD/page_nhs_eng.aspx?id='+id;
const bc=id=>'https://apps.gov.bc.ca/pub/bcgnws/names/'+id+'.html';
const nwt='https://www.ece.gov.nt.ca/sites/ece/files/resources/nwt_gazetteer_2017_0.pdf#page=24';
const posts=[];
function site(name,end,company,source,note,positions,{camp=false,military=false,aliases=[],dates}={}){
 const id='post-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
 const operator=typeof company==='function'?company:()=>company;
 for(const [i,[from,x,y]] of positions.entries()){
  posts.push({id,name,aliases,outpost:true,camp,military,type:military?'Military post':camp?'Expedition camp':'Trading post',
   from,until:positions[i+1]?.[0]??Math.min(1866,end??1866),operator,source,note,
   dates:dates??(end?positions[0][0]+'–'+end:'From '+positions[0][0]),
   center:[x,y],bounds:[[x-.6,y-.3],[x+.6,y+.3]],dotzoom:3,minzoom:3});
 }
}

site('Fort Providence',1823,merged,nwt,
 'Peter Pond established this post on Yellowknife Bay. John Franklin stopped here in 1820. The later settlement of the same name lies farther west.',
 [[1786,-114.149,62.279]],{aliases:['Old Fort Providence']});
site('Fort Chipewyan',null,merged,'https://hermis.alberta.ca/ARHP/Details.aspx?DeptID=1&ObjectID=4665-0012',
 'The post began at Old Fort Point on the south shore of Lake Athabasca. It moved north to Mission Point in the late 1790s and farther east in 1803.',
 [[1788,-110.598,58.645],[1797,-111.18,58.72],[1803,-111.15,58.72]]);
site('Fort Vermilion',null,merged,parks(25),
 'Charles Boyer founded the first of several posts along this stretch of the Peace River. Traders moved the depot around 1830.',
 [[1788,-116.3,58.45],[1830,-116.01,58.39]]);
site('Rocky Mountain Fort',1805,nw,'https://www.fortstjohn.ca/community-and-culture/visit-fort-st-john',
 'This Peace River depot near the mouth of the Pine River supplied expeditions west of the Rockies.',
 [[1794,-120.76,56.15]]);
site('Fort Edmonton',null,bay,'https://namingedmonton.ca/naming-edmonton-a-digital-gazetteer/fort-edmonton-park/',
 'Edmonton House began beside the rival Fort Augustus near present-day Fort Saskatchewan. Both posts moved to Rossdale, then to White Earth Creek and back to Edmonton.',
 [[1795,-113.17,53.77],[1802,-113.5,53.53],[1810,-112.25,53.98],[1813,-113.5,53.53],[1830,-113.51,53.53]],
 {aliases:['Edmonton House','Fort Augustus']});
site('Fort of the Forks',1812,nw,'https://www.statsnwt.ca/community-data/infrastructure/Fort_Simpson.html',
 'The early trading post stood where the Liard meets the Mackenzie. Fort Simpson followed here a decade after the post closed.',
 [[1804,-121.36,61.85]],{aliases:['Fort Simpson']});
site('Fort McLeod',null,merged,bc(20585),
 'James McDougall built Trout Lake House at McLeod Lake. The post later became known as Fort McLeod.',
 [[1805,-123.03,54.987]],{aliases:['Trout Lake House','McLeod Lake']});
const nelson='https://www2.gov.bc.ca/assets/gov/farming-natural-resources-and-industry/natural-resource-use/land-water-use/crown-land/land-use-plans-and-objectives/northeast-region/fortnelson-lrmp/fortnelson_lrmp_plan_1oct1997.pdf#page=55';
site('Fort Nelson',1823,merged,nelson,
 'The first trading post stood on the Fort Nelson River. Its exact position is uncertain. A later post opened upstream in 1865.',
 [[1805,-122.58,59.25]]);
site('Fort Nelson',null,bay,nelson,
 'The company reopened the post upstream, where the Muskwa joins the Fort Nelson River.',
 [[1865,-122.57,58.81]]);
site('Fort St. John',1823,merged,bc(3602),
 'The North West Company built a new post downstream on the Peace River after leaving Rocky Mountain Fort.',
 [[1806,-120.58,56.17]],{aliases:['Fort St John','Fort d’Épinette']});
site('Fort St. James',null,merged,'https://parks.canada.ca/lhn-nhs/bc/stjames/info',
 'Simon Fraser and John Stuart established this post on Stuart Lake. It became a trading centre for the New Caledonia district.',
 [[1806,-124.261,54.444]],{aliases:['Fort St James','Stuart Lake']});
site('Fort Fraser',null,merged,bc(3587),
 'Simon Fraser established a post at the eastern end of Fraser Lake in 1806.',
 [[1806,-124.56,54.06]]);
site('Fort George',null,merged,'https://www.princegeorge.ca/community-culture/heritage/history-prince-george',
 'Simon Fraser founded this post on Lheidli T’enneh territory at the confluence of the Nechako and Fraser rivers.',
 [[1807,-122.73,53.92]],{aliases:['Prince George']});
site('Kootenae House',1812,nw,parks(57),
 'David Thompson used this post near Lake Windermere as a base for exploring the Columbia River and its tributaries.',
 [[1807,-116.04,50.52]],{aliases:['Kootenay House']});
site('Fort Kamloops',null,merged,'https://www.kamloopsmuseum.ca/wp-content/uploads/2025/03/hbc_OCR.pdf#page=2',
 'The Pacific Fur Company founded the post at the meeting of the Thompson rivers in 1812. The North West Company took it over the following year.',
 [[1813,-120.34,50.68]],{aliases:['Fort Cumcloups','Thompson’s River Post'],dates:'British operation from 1813'});
site('Jasper House',null,merged,'https://parks.canada.ca/lhn-nhs/ab/jasperhouse/info/plan',
 'Travellers crossing the Rockies stopped here for supplies and horses. The post moved from Brûlé Lake to the Athabasca River near Jasper Lake in 1830.',
 [[1813,-117.87,53.29],[1830,-117.984,53.143]]);
site('Fort Resolution',null,bay,parks(326),
 'The company built a rival to Grant’s Slave Fort near the mouth of the Slave River. After the companies merged, the post moved to a peninsula facing the Resolution Islands.',
 [[1819,-113.35,61.3],[1822,-113.69,61.17]]);
site('Fort Simpson',null,bay,'https://www.statsnwt.ca/community-data/infrastructure/Fort_Simpson.html',
 'The Hudson’s Bay Company returned to the confluence of the Liard and Mackenzie rivers ten years after the earlier trading post closed.',
 [[1822,-121.36,61.85]]);
site('Fort Liard',null,bay,'https://docs2.cer-rec.gc.ca/ll-eng/llisapi.dll/Open/855554#page=13',
 'After the two companies merged, the Hudson’s Bay Company established this post near the confluence of the Petitot and Liard rivers. Earlier posts stood elsewhere along the Liard.',
 [[1822,-123.47,60.24]],{dates:'At this site from 1822'});
site('Fort Kilmaurs',1836,bay,'https://projects.eao.gov.bc.ca/demi-search/documents/5888e594817b85ae43cf7b4f/download?inline=1#page=138',
 'The first Babine Lake post stood near Morrison Creek Arm. In 1836 the company moved its trade to Fort Babine near the outlet of the lake.',
 [[1822,-126.17,55.04]],{aliases:['Old Fort','Babine Lake']});
site('Fort Assiniboine',null,bay,parks(6),
 'Goods travelled overland from Edmonton to this post, then by boat up the Athabasca toward the mountain passes.',
 [[1823,-114.77,54.33]]);
site('Fort Franklin',1827,'John Franklin’s second overland expedition',parks(1820),
 'Franklin’s party spent two winters at the Délı̨nę fishery on Great Bear Lake, preparing for its journey to the Arctic coast.',
 [[1825,-123.45,65.2]],{camp:true,aliases:['Déline','Franklin’s Fort']});
site('Fort Connolly',null,bay,bc(2719),
 'James Douglas established the post at Bear Lake. Accounts differ on its exact location around Tsaytut Bay.',
 [[1826,-126.86,56.19]],{aliases:['Fort Connelly','Bear Lake']});
site('Fort Halkett',1875,bay,'https://bcparks.ca/smith-river-falls-fort-halkett-park/',
 'The company traded with Kaska, Sekani and Dene-Thah communities here. In 1832 it moved the post up the Liard to the mouth of the Smith River.',
 [[1829,-123.13,59.54],[1832,-126.46,59.56]]);
site('Fort Reliance',1835,'George Back’s Arctic Land Expedition',parks(325),
 'Back’s expedition wintered near the mouth of the Lockhart River at the eastern end of Great Slave Lake.',
 [[1833,-109.01,62.78]],{camp:true,aliases:['Old Fort Reliance']});
site('Fort Babine',null,bay,bc(37895),
 'The Hudson’s Bay Company moved its post north from Fort Kilmaurs to the salmon fisheries at the outlet of Babine Lake.',
 [[1836,-126.625,55.318]],{aliases:['Babine Lake']});
site('Fort Good Hope',null,bay,'https://www.statsnwt.ca/community-data/infrastructure/Fort_Good_Hope.html',
 'The North West Company established the first post in 1805. Traders moved it several times before choosing this location on the lower Mackenzie River in 1839.',
 [[1839,-128.63,66.26]],{dates:'At this site from 1839'});
site('Fort Selkirk',1852,bay,'https://yukon.ca/sites/default/files/tc/tc-fort-selkirk-historic-site-management-plan.pdf#page=12',
 'The post stood at the meeting of the Pelly and Yukon rivers. The company left in 1852 after a confrontation with Chilkat traders.',
 [[1848,-137.34,62.78]]);
site('Fort Rae',null,bay,nwt,
 'The Hudson’s Bay Company moved its post from Marten Lake to the North Arm of Great Slave Lake in 1852.',
 [[1852,-115.772,62.659]],{aliases:['Old Fort Rae']});

// The grid's symbols have no reliable names. Mark independently documented
// sites and only the years of British occupation, including interruptions.
function fort(name,x,y,periods,source,note,operator='British Army'){
 for(const [from,until] of periods)site(name,until,operator,source,note,[[from,x,y]],{
  military:true,dates:until===from+1?String(from):from+'–'+until
 });
}
const straits='https://www.mackinacparks.com/explore/history/';
const detroit='https://www.detroithistorical.org/learn/online-research/';
const indiana='https://www.in.gov/history/state-historical-markers/find-a-marker/';
fort('Fort Oswego',-76.515,43.461,[[1727,1756]],
 'https://www.nps.gov/articles/000/a-timeline-history-of-the-oneida-carry.htm',
 'New York established this fortified trading post on Lake Ontario at the mouth of the Oswego River. French forces captured it in 1756.','Province of New York');
fort('Fort Prince George',-82.91,34.856,[[1753,1768]],
 'https://www.scdar.org/fort-prince-george-history',
 'South Carolina built the fort near the Cherokee town of Keowee. The original site now lies beneath Lake Keowee.','South Carolina');
fort('Fort Frederick',-78.006,39.611,[[1756,1764]],
 'https://dnr.maryland.gov/publiclands/pages/western/fortfrederick/history-ffsp.aspx',
 'Maryland built this stone fort near the Potomac River. Families continued to shelter here through the spring of 1764.','Province of Maryland');
fort('Fort Ligonier',-79.238,40.241,[[1758,1766]],
 'https://www.fortligonier.org/plan/french-indian-war-sites/',
 'A supply post on the Forbes Road during the British advance toward the forks of the Ohio.');
fort('Fort Stanwix',-75.456,43.211,[[1758,1763]],
 'https://irma.nps.gov/DataStore/FileSource/Get/2186013?filename=FOST_Fort+Stanwix+NM+Landscape_CLI+Update+Park+Report_2026-rev.pdf#page=37',
 'The British garrison guarded the Oneida Carry between the Mohawk River and Wood Creek. The fort remained after the garrison left.');
fort('Fort Ontario',-76.508,43.467,[[1755,1756],[1759,1777],[1782,1796]],
 'https://historicfortontario.com/see-history-alive/',
 'This fort on the east bank of the Oswego River was rebuilt after the French attack of 1756 and again during the American Revolution.');
fort('Fort Niagara',-79.063,43.261,[[1759,1796],[1813,1815]],
 'https://www.oldfortniagara.org/old-fort-niagara-s-long-history',
 'British forces captured the French fort at the mouth of the Niagara River in 1759. They held it again during the War of 1812.');
fort('Fort Pitt',-80.009,40.441,[[1759,1772]],
 'https://www.fortpittblockhouse.com/what-was-fort-pitt/',
 'The British built Fort Pitt near the former French Fort Duquesne, where the Allegheny and Monongahela rivers meet.');
fort('Fort Detroit',-83.047,42.329,[[1760,1779]],
 detroit+'blog/new-display-fort-lernoult-flagpole-base',
 'British forces took over the French post in 1760. During the American Revolution they built Fort Lernoult on higher ground.');
fort('Fort Lernoult',-83.051,42.333,[[1779,1796],[1812,1813]],
 detroit+'encyclopedia-of-detroit/fort-lernoult',
 'The new fort replaced the earlier riverside defenses at Detroit. British forces briefly regained it during the War of 1812.');
fort('Fort Miamis',-85.13,41.094,[[1760,1763]],
 indiana+'fort-miamis/',
 'A former French post near the head of the Maumee River, in present-day Fort Wayne.');
fort('Fort Ouiatenon',-86.963,40.407,[[1761,1763]],
 indiana+'fort-ouiatenon/',
 'The French transferred this Wabash River post to the British in 1761. Native forces took it in 1763.');
fort('Fort Michilimackinac',-84.734,45.787,[[1761,1763],[1764,1781]],
 straits+'colonial-michilimackinac-history/',
 'The British lost this mainland post in 1763 and returned the following year. They later moved the garrison to Mackinac Island.');
fort('Sault Ste. Marie',-84.351,46.498,[[1762,1763]],
 'https://www.govinfo.gov/content/pkg/USREPORTS-72/pdf/USREPORTS-72-211.pdf#page=32',
 'Alexander Henry described a small British detachment at the rapids and a fire that destroyed much of the post in December 1762.');
fort('Fort de Chartres',-90.159,38.084,[[1765,1772]],
 'https://dnrhistoric.illinois.gov/experience/sites/site.fort-de-chartres.html',
 'British troops occupied this former French fort in the Illinois Country until the Mississippi undermined its walls.');
fort('Fort Mackinac',-84.617,45.852,[[1781,1796],[1812,1815]],
 straits+'fort-mackinac-history/',
 'The island fort succeeded Fort Michilimackinac on the mainland. British troops returned during the War of 1812.');
const ontario='https://parks.canada.ca/lhn-nhs/on/';
fort('Fort York',-79.404,43.639,[[1793,1870]],
 'https://www.toronto.ca/legdocs/2005/agendas/committees/edp/edp051109/it006.pdf#page=16',
 'The British built this post to defend the harbour of York, now Toronto. The garrison rebuilt the fort after the American attack of 1813.');
fort('Fort Amherstburg',-83.112,42.109,[[1796,1813]],
 ontario+'malden/culture/histoire-history',
 'British troops established the fort near the mouth of the Detroit River and destroyed it on retreat in 1813. Fort Malden later occupied this site.');
fort('Fort George, Niagara',-79.063,43.249,[[1796,1813]],
 ontario+'fortgeorge/culture/fort-george',
 'After handing Fort Niagara to the United States, British forces built a new headquarters on the opposite bank. American forces captured it in 1813.');
fort('Fort St. Joseph',-83.948,46.063,[[1796,1812]],
 ontario+'stjoseph/culture/histoire-history',
 'This post on St. Joseph Island was the starting point for the British expedition that captured Fort Mackinac in July 1812.');
site('Sault Ste. Marie trading post',1814,nw,ontario+'ssmarie/culture/histoire-history',
 'The North West Company built a post on the north bank of the rapids in 1797 and a lock the next year. American forces attacked the post in 1814.',
 [[1797,-84.349,46.515]]);
site('Fort William',null,merged,
 'https://parks.canada.ca/lhn-nhs/qc/lachine/culture/histoire-history/site/voyageurs',
 'In 1803 the North West Company moved its annual rendezvous from Grand Portage to the mouth of the Kaministiquia River.',
 [[1803,-89.253,48.38]]);

export const ukOutposts=posts;
