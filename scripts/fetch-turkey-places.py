"""Prepare the retained Türkiye place audit from a HOT GeoJSON zip and GeoNames TR.zip.
Run from the atlas checkout with Python 3 and Shapely 2. All network inputs are explicit.
"""
import argparse
import collections
import gzip
import hashlib
import json
import math
import re
import unicodedata
import zipfile
from pathlib import Path

from shapely import STRtree
from shapely.geometry import Point, shape

parser = argparse.ArgumentParser()
parser.add_argument('hot', type=Path)
parser.add_argument('geonames', type=Path)
parser.add_argument('directory', type=Path)
parser.add_argument('output', type=Path)
args = parser.parse_args()
base = Path('dist/data/europe/turkey')
legacy = json.loads(Path('scripts/statistics-sources/europe/turkey-places-osm.json').read_bytes())['places']
old = {'node/'+str(p['osm']): p for p in legacy}

def readbin(path):
    return json.loads(gzip.decompress(path.read_bytes()))

def key(name):
    s = unicodedata.normalize('NFKD', (name or '').lower().replace('ı','i'))
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return ''.join(c for c in re.sub(r'\s+(mahallesi|koyu|mezrasi)$','',s) if c.isalnum())

def distance(a,b):
    return 111195 * math.hypot((a.x-b.x)*math.cos(math.radians(a.y)), a.y-b.y)

def clean(s):
    return unicodedata.normalize('NFC',(s or '').strip())

catalogue = readbin(base/'catalogue.bin')
units = []
for chunk in catalogue['chunks'].values():
    if chunk['level']==3:
        units.extend(readbin(base/chunk['file'])['regions']['features'])
districts = [shape(f['geometry']) for f in units]
tree = STRtree(districts)
def district(point, hint=None):
    matches = sorted(tree.query(point,predicate='intersects'),key=lambda i:units[i]['properties']['id'])
    return next((units[i]['properties']['id'] for i in matches if units[i]['properties']['id']==hint),
                units[matches[0]]['properties']['id'] if len(matches) else None)

with zipfile.ZipFile(args.hot) as archive:
    features=json.loads(archive.read('populated_places.geojson'))['features']
    date=re.search(r'Snapshot:\s*(\S+)',archive.read('README.txt').decode())[1]
types=('city','town','village','hamlet')
rows={}
destinations={}
excluded={}
candidates=[]
residential=collections.defaultdict(list)
for f in features:
    p=f['properties']
    name=clean(p.get('name_tr') or p.get('name'))
    kind=p.get('place')
    if kind not in types:
        if not kind and name and p.get('landuse')=='residential' and p.get('adm0_pcode')=='TUR':
            residential[key(name)].append(f)
        continue
    ident=p['id']
    if not name or kind=='hamlet' and key(name) in {'mezra','yayla'}:
        excluded[ident]='generic hamlet label' if name else 'unnamed'
        continue
    geom=shape(f['geometry'])
    point=geom if geom.geom_type=='Point' else geom.representative_point()
    hint='TR-D-'+(p.get('adm2_pcode') or '').removeprefix('TUR')
    parent=district(point,hint)
    if not parent:
        excluded[ident]='outside atlas districts'
        continue
    candidates.append((ident,name,kind,geom,point,parent,[clean(p.get(k)) for k in ['name','name_en']]))
# Preserve a previously listed town only with a current matching source or other corroboration.
# Former city links take priority when the export contains both a node and a place area.
candidates.sort(key=lambda r:(r[0] not in old,r[3].geom_type!='Point',types.index(r[2]),r[0]))
by_name=collections.defaultdict(list)
def add(ident,name,kind,point,parent,aliases):
    names=sorted(set(n for n in aliases if n and n!=name))
    rows[ident]=[name,kind,[round(point.x,7),round(point.y,7)],parent,names]
    for k in {key(n) for n in [name,*names]}:
        if k: by_name[k].append(ident)
def location(ident):
    return Point(rows[ident][2])
for ident,name,kind,geom,point,parent,aliases in candidates:
    nearby=[]
    for rid in by_name[key(name)]:
        if rows[rid][3]!=parent and name!='Tandır Yaylası':continue
        dist=distance(point,location(rid))
        # Adjacent fragments of one named pasture and verified node/area duplicates.
        repeated_pasture=name=='Tandır Yaylası' and rid.startswith('node/1194') and ident.startswith('node/1194')
        corroborated=name in {'Pamukkale','Müsellim','Dolhanlar','Tipili','Sukenarı','Köklükaya','Ahlat'} and dist<1000
        if (repeated_pasture or corroborated or dist<=250 or geom.geom_type!='Point' and geom.covers(location(rid))):
            nearby.append((dist,rid))
    if nearby:
        target=min(nearby)[1]
        destinations[ident]=target
        rows[target][4]=sorted(set(rows[target][4]+[n for n in [name,*aliases] if n and n!=rows[target][0]]))
    else:
        add(ident,name,kind,point,parent,aliases)
        destinations[ident]=ident

# Corroborate additional places only when the national GeoNames file and a named
# residential footprint independently identify the same inhabited place in one district.
# Urban neighbourhoods, historical and abandoned places do not qualify.
gn_stats=collections.Counter()
with zipfile.ZipFile(args.geonames) as archive:
    geo=[line.split('\t') for line in archive.read('TR.txt').decode().splitlines()]
for e in geo:
    if e[7] not in {'PPLC','PPLA','PPLA2','PPLA3','PPL','PPLL','PPLF'}: continue
    ident='gn/'+e[0]
    pt=Point(float(e[5]),float(e[4]))
    name=clean(e[1])
    ks={key(n) for n in [name,e[2],*e[3].split(',')] if n}
    matches={rid for k in ks for rid in by_name.get(k,[]) if distance(pt,location(rid))<=2000}
    if matches:
        gn_stats['near mapped names']+=1
        continue
    footprints=[f for f in residential.get(key(name),[]) if shape(f['geometry']).distance(pt)<.004]
    if len(footprints)!=1:
        gn_stats['without unique residential confirmation']+=1
        continue
    f=footprints[0]
    p=f['properties']
    area=shape(f['geometry'])
    inside=pt if area.covers(pt) else area.representative_point()
    parent=district(inside)
    if not parent or parent!=district(pt) or any(distance(location(rid),inside)<1500 for rid in by_name.get(key(name),[])):
        gn_stats['ambiguous or outside']+=1
        continue
    label=clean(p.get('name_tr') or p['name'])
    kind='village' if label.lower().endswith(' köyü') or e[7]=='PPLF' else 'locality'
    add(ident,label,kind,inside,parent,[name,e[2]])
    destinations[p['id']]=ident
    gn_stats['added with residential confirmation']+=1

# The 2025 TurkiyeAPI directory identifies formal villages and belde towns by
# district. Use its identity only when there is a matching independent point.
directory=args.directory
def registry(file):
    return json.loads((directory/(file+'.json')).read_bytes())
atlas_units={r['id']:r for r in catalogue['records']}
admin={}
for r in registry('districts'):
    province='TR-P-'+str(r['provinceId']).zfill(2)
    spelling=key(r['name'])
    choices=[d for d in atlas_units.values() if d.get('parent')==province and
             (key(d['en'])==spelling or (spelling=='merkez' and (d['kind']=='Central district' or key(d['en'])==key(atlas_units[province]['en']))) or
              any(key(a)==spelling for a in d.get('aliases',[])))]
    if len(choices)==1:admin[r['id']]=choices[0]['id']
gn_by_name=collections.defaultdict(list)
for e in geo:
    if e[7] in {'PPLC','PPLA','PPLA2','PPLA3','PPL','PPLL','PPLF'}:
        for k in {key(n) for n in [e[1],e[2],*e[3].split(',')] if n}:
            gn_by_name[k].append(e)
import csv
from difflib import SequenceMatcher
alt_areas=collections.defaultdict(list)
with (directory/'admin-tr.csv').open(encoding='utf-8-sig') as stream:
    for entry in csv.DictReader(stream):
        if entry['level'] not in ('mahalle','koy'):continue
        oid=entry['osm_id']
        oid=('node/' if oid.startswith('n') else 'relation/')+oid[1:]
        names=[entry['name'],*filter(None,entry['alt_names'].split(';'))]
        if oid in rows:
            row=rows[oid]
            for n in names:
                if n!=row[0] and n not in row[4]:row[4].append(n)
                if oid not in by_name[key(n)]:by_name[key(n)].append(oid)
        for n in names:
            alt_areas[key(n)].append((oid,entry))
wiki_file=directory/'wikipedia.json'
wiki=json.loads(wiki_file.read_bytes()) if wiki_file.exists() else readbin(args.output)['wikiCoordinates']
wiki_districts={}
wiki_used={}

registered={}
registry_names={}
claimed=set()
unlocated={}
for kind,entries in [('town',[r for r in registry('municipalities') if r['type']=='town']),('village',registry('villages'))]:
    for place in sorted(entries,key=lambda p:not any(rows[i][0]==p['name'] and rows[i][3]==admin.get(p['districtId']) for i in by_name.get(key(p['name']),[]))):
        label=place['name']
        rid=kind+'/'+str(place['id'])
        parent=admin.get(place['districtId'])
        k=key(label)
        registry_names[rid]=label
        hits=[i for i in by_name.get(k,[]) if rows[i][3]==parent]
        # Ormanlı Beldesi and Ormanlı Köyü are separate places in Ereğli.
        # https://yandex.com.tr/maps/104768/eregli/geo/ormanli_beldesi/2215973064/
        # https://yandex.com.tr/maps/104768/eregli/geo/ormanli_koyu/2215970552/
        if rid in {'town/3928','village/34687'}:
            hits=['node/2305072271' if kind=='town' else 'node/9657346659']
        if len(hits)>1:
            preferred_type=[i for i in hits if rows[i][1]==kind]
            if len(preferred_type)==1:hits=preferred_type
        if len(hits)>1:
            exact=[i for i in hits if key(rows[i][0])==k and rows[i][1] in ('village','town')]
            if len(exact)==1:hits=exact
        if not hits and parent:
            candidates=[e for e in gn_by_name.get(k,[]) if district(Point(float(e[5]),float(e[4])))==parent]
            if len(candidates)>1:
                candidates=[e for e in candidates if key(e[1])==k]
            if len(candidates)==1:
                e=candidates[0];gid='gn/'+e[0]
                # A historic gazetteer name may already have a dot under its modern name.
                pt=Point(float(e[5]),float(e[4]))
                nearby={i for n in [e[1],*e[3].split(',')] for i in by_name.get(key(n),[])
                        if rows[i][3]==parent and distance(pt,location(i))<1500}
                if len(nearby)==1:hits=list(nearby)
                elif not nearby and gid not in rows:
                    add(gid,label,kind,pt,parent,[e[1],e[2]])
                    hits=[gid]
            if not hits:
                areas=[f for f in residential.get(k,[]) if district(shape(f['geometry']).representative_point())==parent]
                if len(areas)==1:
                    f=areas[0];fid=f['properties']['id']
                    if fid not in rows:add(fid,label,kind,shape(f['geometry']).representative_point(),parent,[])
                    hits=[fid]
        if not hits and parent:
            extra=[(oid,e) for oid,e in alt_areas.get(k,[]) if district(Point(float(e['lon']),float(e['lat'])))==parent]
            extra=dict(extra)
            if len(extra)==1:
                oid,e=next(iter(extra.items()))
                mapped=destinations.get(oid,oid)
                if mapped not in rows:add(mapped,label,kind,Point(float(e['lon']),float(e['lat'])),parent,[e['name']])
                hits=[mapped]
        if len(hits)!=1 and rid in wiki and parent:
            title,xy=wiki[rid];pt=Point(xy)
            geographic=district(pt)
            if geographic and geographic!=parent:
                same_site=[i for i in by_name.get(k,[]) if i not in claimed and distance(pt,location(i))<1200]
                if len(same_site)==1:
                    hits=same_site
                    wiki_districts[hits[0]]=parent
                    wiki_used[rid]=title
            if geographic==parent:
                local=[i for i in hits if distance(pt,location(i))<750]
                if len(local)==1:hits=local
                elif not hits:
                    gid='registry/'+str(place['id'])
                    add(gid,label,kind,pt,parent,[])
                    hits=[gid]
                if len(hits)==1:wiki_used[rid]=title
        if len(hits)!=1:
            unlocated[rid]=[label,parent or place['districtId'],'ambiguous' if hits else 'no confirmed position']
            continue
        i=hits[0]
        if i in claimed:
            unlocated[rid]=[label,parent,'conflicting identity']
            continue
        claimed.add(i)
        registered[rid]=i
        if rows[i][1] not in ('city','town') or kind=='town':rows[i][1]=kind
        if rows[i][0]!=label and label not in rows[i][4]:rows[i][4].append(label)
# Some official names include the old subdistrict (bucak), and several villages
# moved between districts after the atlas boundary survey. Check the full name
# before comparing the district-specific listings against nearby mapped points.
def retained_lookup(filename,field):
    file=directory/filename
    return json.loads(file.read_bytes()) if file.exists() else readbin(args.output).get(field,{})
local_sites=retained_lookup('directory-coordinates.json','districtListings')
other_sites=retained_lookup('second-directory.json','secondaryListings')
listing_used={}
for rid,(label,parent,why) in list(unlocated.items()):
    name=key(label)
    transformed=re.sub(r'\s+Bucağı\s+', ' ', label)
    paren=re.fullmatch(r'(.+) \((.+) Bucağı\)',label)
    if paren:transformed=paren[2]+' '+paren[1]
    targets=[i for i in by_name.get(key(transformed),[]) if rows[i][3]==parent and i not in claimed]
    target=targets[0] if len(targets)==1 else None
    evidence=local_sites.get(rid) or other_sites.get(rid)
    if evidence and not target:
        xy=evidence[2];p=Point(xy)
        words=re.sub(r'\s*\(.*\)','',label).split()
        short=key(words[-1])
        local_keys={name,short}
        ids={i for k in local_keys for i in by_name.get(k,[]) if i not in claimed}
        close=sorted((distance(p,location(i)),i) for i in ids)
        if close and close[0][0]<2100 and (len(close)==1 or close[1][0]>max(2500,3*close[0][0])):target=close[0][1]
        if not target:
            # Require independent spatial corroboration for a new point.
            verification=wiki.get(rid)
            if not verification and rid in other_sites and rid in local_sites:verification=[None,other_sites[rid][2]]
            gn=[e for k in local_keys for e in gn_by_name.get(k,[]) if key(e[1])==name and distance(p,Point(float(e[5]),float(e[4])))<1200]
            if not verification and len({e[0] for e in gn})==1:verification=[None,[float(gn[0][5]),float(gn[0][4])]]
            geographic=district(p)
            if verification and geographic and distance(p,Point(verification[1]))<1500:
                candidates=sorted((distance(p,location(i)),i) for i in rows if rows[i][3]==geographic)
                if candidates and candidates[0][0]>350:
                    target='registry/'+rid.split('/')[1]
                    add(target,label,'village',p,geographic,[])
        if target:listing_used[rid]=evidence[1]
    if target:
        if rows[target][3]!=parent:wiki_districts[target]=parent
        registered[rid]=target;claimed.add(target);del unlocated[rid]
        if rows[target][1] not in ('city','town'):rows[target][1]='village'

# Reviewed ambiguous identities. Coordinates stay at the named OSM settlement
# centre when the directory uses a qualifier, an older name, or a different district.
reviewed={
 'village/32874':('node/9450578018','https://yandex.com.tr/maps/103875/usak/geo/selvioglu_koyu/2215885284/'),
 'village/1832':('node/2292400208','https://yandex.com.tr/maps/geo/yukariagadeve_koyu/2216235168/'),
 'village/12214':('node/2302771637','https://kmhesaplama.com/erzincan/kemaliye/kekikpinari/'),
 'village/14848':('node/1495402029','https://yandex.com.tr/maps/107978/tirebolu/geo/ketencukuru_koyu/2215884860/'),
 'village/18736':('node/1491103521','https://www.kalkinmakutuphanesi.gov.tr/assets/upload/dosyalar/20150204-koy-tasarim-rehberi-ii-san-bak-web.pdf'),
 'village/25127':('node/521452673','https://www.fibhaber.com/nevsehirde-o-koyun-ismi-de-tabelasi-da-degisti'),
 'village/29238':('node/1425938687','https://ilceler.org/index.php/sivas/kangal/imaminkoyu'),
 'village/29468':('node/2398213386','https://emlakkaracaoren.meb.k12.tr/tema/okulumuz_hakkinda.php'),
 'village/29423':('node/1055335255','https://emlakkaracaoren.meb.k12.tr/tema/okulumuz_hakkinda.php'),
 'village/29485':('node/1056097054','https://kmhesaplama.com/sivas/sarkisla/huyukkoy/'),
 'village/29471':('node/1424203256','https://www.wikidata.org/wiki/Q6070033'),
 'village/29386':('node/2293498311','https://mapcarta.com/27513038'),
}
# These newly or separately registered villages have no corresponding named
# settlement feature at the reported location. The new points are approximate.
independent={
 'village/49416':([35.121001,40.085997],'https://yandex.com.tr/maps/108113/alaca/geo/gulluk_koyu/2216232177/'),
 'village/517177':([41.2686271,37.7555875],'https://koyumuz.com.tr/koy/batman/cesmebasi-merkez'),
 'village/402271':([41.0660395,41.0757612],'https://ilceler.org/rize/camlihemsin/didi')
}
registry_villages={'village/'+str(r['id']):r for r in registry('villages')}
for rid,(xy,url) in independent.items():
    target='registry/'+rid.split('/')[1]
    geographic=district(Point(xy))
    assert geographic, rid
    add(target,registry_names[rid],'village',Point(xy),geographic,[])
    reviewed[rid]=(target,url)
for rid,(target,url) in reviewed.items():
    assert target in rows
    registered[rid]=target
    unlocated.pop(rid,None)
    listing_used[rid]=url
    parent=admin[registry_villages[rid]['districtId']]
    if parent!=rows[target][3]:wiki_districts[target]=parent

print('Registry mapped:',len(registered),'unlocated',len(unlocated),'districts',len(admin))

# Compare added points against the full mapped layer. Merge alternate village
# spellings and names qualified with köy when they refer to the same small site.
records_list=list(rows)
locations=[location(i) for i in records_list]
near_tree=STRtree(locations)
registered_by_target={target:rid for rid,target in registered.items()}
# Documented historic names and duplicate gazetteer coordinates.
# Boyluca/Halazara: https://acikerisim.tbmm.gov.tr/server/api/core/bitstreams/42c011d2-44d8-498e-8353-41a658b94ba9/content
# Yaylaköy/Elevit: https://camlihemsin.org/makale-elevit-225
merged={'node/2526798324':'node/9450578018','node/10957904480':'node/1495156398',
        'node/1415765448':'node/8074370913','gn/321598':'node/1260517054',
        'gn/302613':'node/2292400154'}
for i,source in enumerate(records_list):
    if source in merged:continue
    name,kind,_,parent,aliases=rows[source]
    if kind in ('city','town'):continue
    for j in near_tree.query(locations[i],predicate='dwithin',distance=.006):
        target=records_list[j]
        if i==j or target in merged or rows[target][3]!=parent:continue
        if source in registered_by_target and target in registered_by_target:continue
        def priority(s):return (s.startswith('node/'),s in registered_by_target,s.startswith('way/'),s)
        if priority(source)>=priority(target):continue
        other=rows[target][0]
        a,b=key(name),key(other)
        dist=distance(locations[i],locations[j])
        known=key(other) in {key(n) for n in aliases} or key(name) in {key(n) for n in rows[target][4]}
        equivalent=a.removesuffix('koy')==b.removesuffix('koy') or SequenceMatcher(None,a,b).ratio()>=.77
        if (known and dist<500) or (equivalent and dist<160) or (source.startswith('gn/') and dist<6):
            merged[source]=target
            break
for source,target in merged.items():
    while target in merged:target=merged[target]
    merged[source]=target
    original=rows.pop(source)
    rows[target][4]=sorted(set(rows[target][4]+[original[0],*original[4]])-{rows[target][0]})
    destinations[source]=target
for source,target in merged.items():
    if source in wiki_districts:wiki_districts[target]=wiki_districts.pop(source)
for mapping in [registered,destinations]:
    for k,v in mapping.items():mapping[k]=merged.get(v,v)
for key_id,target in registered.items():
    label=registry_names[key_id]
    if key_id.startswith('town/') and rows[target][1]!='city':rows[target][1]='town'
    # Keep the local documented spelling when the register contains a variant.
    if key_id in ('village/18736','village/14848'):
        rows[target][4]=sorted(set(rows[target][4]+[label]))
        continue
    if rows[target][0]!=label:
        rows[target][4]=sorted(set(rows[target][4]+[rows[target][0]])-{label})
        rows[target][0]=label

for legacy_id,p in old.items():
    if legacy_id not in rows and legacy_id not in destinations and legacy_id not in excluded:
        excluded[legacy_id]='absent from current settlement extract'
result={'districtListings':local_sites,'secondaryListings':other_sites,'usedListings':listing_used,'wikiCoordinates':wiki,'registryDistricts':wiki_districts,'wikiUsed':wiki_used,'registry':registered,'unlocated':unlocated,'snapshot':date,'hotSHA256':hashlib.sha256(args.hot.read_bytes()).hexdigest(),
        'geonamesSHA256':hashlib.sha256(args.geonames.read_bytes()).hexdigest(),
        'records':rows,'matches':{k:v for k,v in destinations.items() if k!=v},
        'excluded':excluded,'geoNamesReview':dict(gn_stats)}
args.output.write_bytes(gzip.compress(json.dumps(result,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
print('Records',len(rows),collections.Counter(r[1] for r in rows.values()),'sources merged or linked',len(result['matches']))
print('Excluded',collections.Counter(excluded.values()),'GeoNames',gn_stats)
print('Original cities absent:',[p['name'] for k,p in old.items() if p['place']=='city' and k not in destinations])
