"""Build compact lap-index archives from saved Jolpica responses.
Usage: python tools/prepare_classics.py /path/to/raw-responses
Each {year}-{round}-{endpoint}-{offset}.json is an unmodified API response.
Donington positions input is a list of [lap, ordered starting-grid positions]
transcribed from https://www.statsf1.com/en/1993/europe/tour-par-tour.aspx.
No simulated clock, flags, tyre compounds, pit stops or GPS.
"""
import json,sys,re
from pathlib import Path
from collections import defaultdict
raw=Path(sys.argv[1]);out=Path(__file__).resolve().parents[1]/'data'
races=[(1993,3,'Donington Park','United Kingdom'),(1996,7,'Catalunya','Spain'),(2000,16,'Suzuka','Japan'),(2008,18,'Interlagos','Brazil'),(2011,7,'Montreal','Canada'),(2021,22,'Yas Marina','United Arab Emirates')]
colours={'mclaren':'#F47600','ferrari':'#FF4545','williams':'#41A4FF','benetton':'#37C997','lotus':'#78C66B','minardi':'#AFAFAF','jordan':'#E5CF31','ligier':'#5394FF','sauber':'#4A9ACB','tyrrell':'#5587C9','footwork':'#DC664F','larrousse':'#8B6A93','lola':'#CBB9E8','red_bull':'#4781D7','mercedes':'#00D7B6','renault':'#F9D047','force_india':'#E49B63','toro_rosso':'#608DDB','brawn':'#D8F18A','bmw_sauber':'#6B8BC8','toyota':'#E75252','honda':'#D7D7CD','alpine':'#61A3E7','aston_martin':'#279D7D','alphatauri':'#6B85BD','alfa':'#C03D63','haas':'#E7E7E7','hrt':'#B7B6AC','virgin':'#E55757','arrows':'#FF9847','prost':'#5597E7','stewart':'#A4A4B6'}
codes={'senna':'SEN','prost':'PRO','hill':'HIL','michael_schumacher':'MSC','barrichello':'BAR','barbazza':'BBZ','de_cesaris':'DCE','lehto':'LEH','wendinger':'WEN','wurz':'WUR','michael_andretti':'AND','andretti':'AND','damon_hill':'HIL','jean_alesi':'ALE','alesi':'ALE','fittipaldi':'FIT','christian_fittipaldi':'FIT','jv':'VIL','villeneuve':'VIL','jacques_villeneuve':'VIL'}
def get(y,r,e,offset=0):return json.loads((raw/f'{y}-{r}-{e}-{offset}.json').read_text())['MRData']
def pages(y,r,e,key):
 p=get(y,r,e);total=int(p['total']);allrows=[]
 for offset in range(0,total,100):
  d=get(y,r,e,offset);assert int(d['total'])==total and int(d['offset'])==offset
  allrows.extend(d['RaceTable']['Races'][0][key])
 return allrows,total
def lapms(t):
 try:
  p=t.split(':');return round(sum(float(x)*60**(len(p)-i-1) for i,x in enumerate(p))*1000)
 except (ValueError,AttributeError):return None
def make(y,r,circuit,country):
 race=get(y,r,'results')['RaceTable']['Races'][0];results=race['Results']
 drivers=[];byid={};grid={};final=[]
 for row in results:
  dr=row['Driver'];co=row['Constructor'];n=int(row['number']);code=codes.get(dr['driverId']) or dr.get('code') or re.sub('[^A-Z]','',dr['familyName'].upper())[:3]
  if code in [d['code'] for d in drivers]:code=code[:2]+str(n%10)
  d={'n':n,'code':code,'name':dr['givenName']+' '+dr['familyName'],'team':co['name'],'color':colours.get(co['constructorId'],'#A5A8AD')}
  drivers.append(d);byid[dr['driverId']]=n
  g=int(row['grid']); 
  if g>0:grid[g]=n
  status=row['status'];classified=row['positionText'].isdigit();dnf=not(status=='Finished' or re.match(r'^\+\d+ Laps?$',status))
  gap=0 if row['position']=='1' else (lapms(row.get('Time',{}).get('time',''))/1000 if row.get('Time',{}).get('time','').startswith('+') and lapms(row['Time']['time']) is not None else status if re.match(r'^\+\d+ Laps?$',status) else None)
  final.append({'driver_number':n,'position':int(row['position']) if classified else None,'number_of_laps':int(row['laps']),'gap_to_leader':gap,'dnf':dnf and status not in ('Disqualified','Did not start','Withdrawn','Withdrew'),'dns':status in ('Did not start','Withdrawn','Withdrew'),'dsq':status=='Disqualified','status':status,'best':lapms(row.get('FastestLap',{}).get('Time',{}).get('time',''))})
 total=int(results[0]['laps']);lap_rows=[[] for _ in range(total+1)]
 for g,n in sorted(grid.items()):lap_rows[0].append([n,g,None,None,None,None])
 if y==1993:
  chart=json.loads((raw/'donington-grid-chart.json').read_text());assert len(chart)==total
  for lap,order in chart:lap_rows[lap]=[[grid[g],pos,None,None,None,None] for pos,g in enumerate(order,1)]
  source='StatsF1 lap chart; Jolpica classification';timed=False;pit_available=False
 else:
  laps,nrows=pages(y,r,'laps','Laps');records=defaultdict(dict)
  for obj in laps:
   for v in obj['Timings']:
    n=byid[v['driverId']];lap=int(obj['number']);assert n not in records[lap]
    records[lap][n]=(int(v['position']),lapms(v['time']))
  assert sum(map(len,records.values()))==nrows and set(records)==set(range(1,total+1))
  pit_available=y>=2011;pits=defaultdict(list)
  if pit_available:
   stops,np=pages(y,r,'pitstops','PitStops');assert len(stops)==np
   for p in stops:pits[byid[p['driverId']]].append(int(p['lap']))
  cumulative={};best={};complete=set(byid.values())
  for lap in range(1,total+1):
   for n,(pos,ms) in records[lap].items():
    if ms is None:complete.discard(n)
    elif n in complete:cumulative[n]=cumulative.get(n,0)+ms
    if ms is not None:best[n]=min(ms,best.get(n,ms))
   leader=next((n for n,(pos,ms) in records[lap].items() if pos==1),None)
   for n,(pos,ms) in sorted(records[lap].items(),key=lambda item:item[1][0]):
    gap=(cumulative[n]-cumulative[leader])/1000 if n in complete and leader in complete and n in cumulative and leader in cumulative else None
    pit=sum(p<=lap for p in pits[n]) if pit_available else None
    lap_rows[lap].append([n,pos,ms/1000 if ms is not None else None, gap if gap is not None and gap>=0 else None,best[n]/1000 if n in best else None,pit])
   complete.intersection_update(records[lap])
  source='Jolpica / Ergast lap timing';timed=True
 assert len(lap_rows)==total+1 and all(lap_rows)
 id=y*100+r;file=f'data/replays/classic-{y}-{r}.json'
 date=race['date']+('T'+race['time'] if race.get('time') else '')
 meta={'id':id,'year':y,'title':race['raceName'],'circuit':circuit,'country':country,'date':date,'group':'Historic legends','file':file,'lapArchive':True,'timed':timed}
 obj={'type':'race','sessionKey':id,'lapArchive':True,'timed':timed,'pitAvailable':pit_available,'source':source,'meta':meta,'totalLaps':total,'duration':total+1,'drivers':drivers,'results':final,'lapRows':lap_rows,'status':[],'weather':[],'events':[],'positions':{},'laps':{},'intervals':{},'stints':{},'pits':{}}
 (out.parent/file).write_text(json.dumps(obj,separators=(',',':'),ensure_ascii=False))
 print(y,total,sum(map(len,lap_rows)),'rows',len(drivers),'drivers',source)
 return meta
if __name__=='__main__':
 catalog=json.loads((out/'archive.json').read_text())
 catalog['races']=[x for x in catalog['races'] if not x.get('lapArchive')]+[make(*x) for x in races]
 (out/'archive.json').write_text(json.dumps(catalog,indent=2,ensure_ascii=False)+'\n')
