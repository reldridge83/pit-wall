"""Convert downloaded OpenF1 datasets to compact, offline replay files.
Usage: python tools/prepare_data.py /path/to/raw-data
Raw filenames are documented in README.md. No third-party dependencies.
"""
import json, sys
from pathlib import Path
from datetime import datetime
from collections import defaultdict
raw=Path(sys.argv[1]); out=Path(__file__).resolve().parent.parent/'data'
def get(x): return json.loads((raw/(x+'.json')).read_text())
def stamp(s): return datetime.fromisoformat(s).timestamp() if s else None
def write(name,obj): (out/name).write_text(json.dumps(obj,separators=(',',':'),ensure_ascii=False))
def driver(x): return {'n':x['driver_number'],'code':x['name_acronym'],'name':x['full_name'].title(),'team':x['team_name'],'color':'#'+x['team_colour'] if x.get('team_colour') else '#A5A8AD'}
sessions=get('silverstone-2025-sessions')
for typ in ['race','qual']:
 control=get(typ+'-race_control'); laps=get(typ+'-laps'); drivers=get(typ+'-drivers'); result=get(typ+'-session_result')
 session=next(x for x in sessions if x['session_name']==('Race' if typ=='race' else 'Qualifying'))
 started=[x for x in control if x['message']=='SESSION STARTED']
 finished=[x for x in control if x['message']=='SESSION FINISHED']
 start=stamp(started[0]['date']); finish=stamp(finished[-1]['date'])
 def t(s): return round(stamp(s)-start,3)
 def gather(rows,fn):
  o=defaultdict(list)
  for x in rows:
   val=fn(x)
   if val is not None: o[x['driver_number']].append(val)
  return {k:sorted(v,key=lambda a:a[0]) for k,v in o.items()}
 def lap(x):
  if not x['date_start']: return
  a=t(x['date_start']); d=x.get('lap_duration')
  return [a,x['lap_number'],d,x.get('duration_sector_1'),x.get('duration_sector_2'),x.get('duration_sector_3'),x.get('is_pit_out_lap',False)]
 statuses=[]
 phases=[]
 for x in started:
  q=x.get('qualifying_phase')
  if q and not any(p[0]==q for p in phases):
   e=next((v for v in finished if v.get('qualifying_phase')==q),None)
   phases.append([q,t(x['date']),t(e['date']) if e else round(finish-start)])
 for x in control:
  a=t(x['date']); cat=x['category']; flag=x['flag']; message=x['message']; scope=x['scope']
  f=None
  if cat=='SafetyCar':
   if 'VIRTUAL SAFETY CAR' in message: f='VSC'
   elif 'SAFETY CAR' in message: f='SC'
  elif cat=='Flag' and scope=='Track': f={'GREEN':'GREEN','CLEAR':'GREEN','RED':'RED','YELLOW':'YELLOW','DOUBLE YELLOW':'YELLOW','CHEQUERED':'CHEQUERED'}.get(flag)
  if f: statuses.append([a,f])
 race_end=round(finish-start)
 # Chequered flag marks the winner; allow remaining cars to finish. Final classification then applies.
 last_completed=max([t(x['date_start'])+x['lap_duration'] for x in laps if x.get('date_start') and x.get('lap_duration')] or [race_end])
 duration=round(max(race_end,last_completed))
 data={'type':typ,'sessionKey':session['session_key'],'officialStart':session['date_start'],'start':datetime.fromtimestamp(start).astimezone().isoformat(),'duration':duration,'finish':race_end,'drivers':[driver(x) for x in drivers],
 'results':[{k:x.get(k) for k in ['driver_number','position','number_of_laps','duration','gap_to_leader','dnf','dns','dsq','points']} for x in result],
 'laps':gather(laps,lap),'status':statuses,'phases':phases,
 'events':[[t(x['date']),x['message'],x['category'],x['flag'],x['lap_number']] for x in control if t(x['date'])>=0],
 'weather':[[t(x['date']),x['air_temperature'],x['track_temperature'],x['rainfall'],x['humidity']] for x in get(typ+'-weather')]}
 if typ=='race':
  data['totalLaps']=max(x['number_of_laps'] for x in result)
  data['positions']=gather(get('race-position'),lambda x:[t(x['date']),x['position']])
  data['intervals']=gather(get('race-intervals'),lambda x:[t(x['date']),x.get('gap_to_leader'),x.get('interval')])
  data['stints']=gather(get('race-stints'),lambda x:[x['lap_start'],x['lap_end'],x.get('compound'),x.get('tyre_age_at_start')])
  data['pits']=gather(get('race-pit'),lambda x:[t(x['date']),x['lap_number'],x.get('stop_duration')])
 write(typ+'.json',data)
print('Replay built')
calendar=[]
names={'Practice 1','Practice 2','Practice 3','Sprint Qualifying','Sprint','Qualifying','Race'}
for year in (2026,2027):
 sessions=[x for x in get('sessions-'+str(year)) if not x.get('is_cancelled') and x['session_name'] in names]
 for x in sessions:
  if x['session_name']=='Race':
   weekend=[{'name':s['session_name'],'start':s['date_start'],'end':s.get('date_end'),'id':s['session_key']} for s in sessions if s['meeting_key']==x['meeting_key']]
   weekend.sort(key=lambda s:stamp(s['start']))
   calendar.append({'date':x['date_start'],'end':x.get('date_end'),'year':year,'country':x['country_name'],'circuit':x['circuit_short_name'],'location':x['location'],'sessionKey':x['session_key'],'meetingKey':x['meeting_key'],'sessions':weekend})
calendar.sort(key=lambda x:stamp(x['date']))
summary={'asOf':'2026-12-20','calendarChecked':'2026-12-21','calendar':calendar,'standingsDate':'2025-07-06','standingsEvent':'2025 British Grand Prix'}
if (raw/'latest-drivers.json').exists() and (raw/'latest-championship_drivers.json').exists() and (raw/'latest-championship_teams.json').exists():
 prefix='latest'; summary['standingsDate']='2026-12-06';summary['standingsEvent']='2026 Abu Dhabi Grand Prix'
else: prefix='race'
dmap={x['driver_number']:driver(x) for x in get(prefix+'-drivers')}
summary['drivers']=[dict(dmap.get(x['driver_number'],{'n':x['driver_number'],'code':'#'+str(x['driver_number']),'name':'Driver '+str(x['driver_number']),'team':'','color':'#A5A8AD'}),pos=x['position_current'],points=x['points_current']) for x in get(prefix+'-championship_drivers') if x.get('position_current')]
summary['teams']=[{'name':x['team_name'],'pos':x['position_current'],'points':x['points_current']} for x in get(prefix+'-championship_teams') if x.get('position_current')]
summary['lastResults']=[dict(dmap.get(x['driver_number'],{'n':x['driver_number'],'code':'#'+str(x['driver_number']),'name':'Driver '+str(x['driver_number']),'team':'','color':'#A5A8AD'}),pos=x['position'],points=x.get('points'),gap=x.get('gap_to_leader'),dnf=x.get('dnf'),dns=x.get('dns'),dsq=x.get('dsq')) for x in get(prefix+'-session_result') if x.get('position')]
write('season.json',summary)
