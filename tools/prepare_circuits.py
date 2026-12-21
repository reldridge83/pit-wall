#!/usr/bin/env python3
"""Bundle authentic OpenF1 location samples for offline replays.
One sample per driver per recorded second; full-resolution reference lap.
Requests are time-bounded and paced; no synthesized car coordinates.
"""
import collections, concurrent.futures, datetime as dt, json, math, pathlib, threading, time, urllib.request, urllib.parse, urllib.error
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'data'/'circuits'
FILES=['data/race.json','data/replays/11326.json','data/replays/9636.json','data/qual.json']
UTC=dt.timezone.utc
def parse(s):return dt.datetime.fromisoformat(s.replace('Z','+00:00'))
def iso(d):return d.astimezone(UTC).isoformat(timespec='milliseconds')
gate=threading.Lock();next_start=0;starts=collections.deque()
def reserve():
    global next_start
    while True:
        with gate:
            now=time.monotonic()
            while starts and now-starts[0]>=60:starts.popleft()
            allowed=max(next_start,starts[0]+60.1 if len(starts)>=24 else 0)
            if now>=allowed:
                starts.append(now);next_start=now+.55;return
        time.sleep(min(.5,max(.05,allowed-now)))
def fetch(session,start,a,b):
    q=urllib.parse.urlencode({'session_key':session,'date>':iso(start+dt.timedelta(seconds=a)),'date<':iso(start+dt.timedelta(seconds=b))})
    reserve()
    try:
        with urllib.request.urlopen('https://api.openf1.org/v1/location?'+q,timeout=85) as r:
            data=json.load(r)
        if not isinstance(data,list):raise ValueError('unexpected location response')
        return data
    except (TimeoutError,urllib.error.URLError,ValueError) as e:
        if isinstance(e,urllib.error.HTTPError) and e.code==429:
            time.sleep(60)
        if b-a<=120:raise
        mid=(a+b)//2
        print('Splitting',session,a,b,str(e),flush=True)
        return fetch(session,start,a,mid)+fetch(session,start,mid,b)
def choose_laps(d):
    candidates=[]
    for number,laps in d['laps'].items():
        for l in laps:
            if not isinstance(l[2],(int,float)) or not 45<=l[2]<=220 or l[6] or not 1<=l[0]<=d['duration']-l[2]:continue
            candidates.append((l[2],int(number),l[0],l[0]+l[2]))
    # Select several quick completed laps to tolerate imperfect coordinates.
    return sorted(candidates)[:12]
def valid_trace(rows):
    rows=sorted(set(rows))
    if len(rows)<45:return None
    xy=[(x,y) for _,x,y in rows]
    diag=math.hypot(max(x for x,y in xy)-min(x for x,y in xy),max(y for x,y in xy)-min(y for x,y in xy))
    if not diag or math.dist(xy[0],xy[-1])>.12*diag:return None
    if max(math.dist(a,b) for a,b in zip(xy,xy[1:]))>.16*diag:return None
    k=max(1,len(xy)//220)
    return [list(x) for x in xy[::k]]+[list(xy[-1])]
def bundle(filename):
    d=json.loads((ROOT/filename).read_text());session=d['sessionKey'];start=parse(d['start']);duration=d['duration'];candidates=choose_laps(d)
    ranges=[(a,min(duration+1,a+900)) for a in range(0,duration+1,900)]
    if session==9947:ranges=[(0,600)]+[(a,min(duration+1,a+900)) for a in range(600,duration+1,900)]
    collected=collections.defaultdict(dict);paths=[[] for _ in candidates];count=0
    for a,b in ranges:
        data=fetch(session,start,a,b);count+=len(data)
        for q in data:
            n=q.get('driver_number');x=q.get('x');y=q.get('y');ts=q.get('date')
            if not isinstance(n,int) or not isinstance(x,(int,float)) or not isinstance(y,(int,float)) or not ts or (x==0 and y==0):continue
            ms=round((parse(ts)-start).total_seconds()*1000)
            if ms<0 or ms>(duration+1)*1000:continue
            row=[ms,round(x),round(y)];bucket=ms//1000
            old=collected[n].get(bucket)
            if old is None or old[0]<ms:collected[n][bucket]=row
            for i,(_,driver,lo,hi) in enumerate(candidates):
                if n==driver and lo*1000-500<=ms<=hi*1000+500:paths[i].append(tuple(row))
        print(session, f'{b}/{duration}s',len(data),'raw samples',flush=True)
    for c,rows in zip(candidates,paths):
        trace=valid_trace(rows)
        if trace:
            print(session,'trace',c,'points',len(trace),flush=True);break
    else:raise ValueError('No validated closed reference lap for '+str(session))
    positions={str(n):sorted(v.values()) for n,v in collected.items()}
    result={'version':1,'sessionKey':session,'start':d['start'],'source':'OpenF1 location','duration':duration,'trace':trace,'positions':positions}
    OUT.mkdir(exist_ok=True)
    target=OUT/(str(session)+'.json');tmp=target.with_suffix('.tmp');tmp.write_text(json.dumps(result,separators=(',',':')));tmp.replace(target)
    print('SAVED',target.name,len(positions),'drivers',sum(map(len,positions.values())),'samples',target.stat().st_size,flush=True)
if __name__=='__main__':
    import sys
    files=sys.argv[1:] or FILES
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futures={pool.submit(bundle,f):f for f in files}
        failed=False
        for future in concurrent.futures.as_completed(futures):
            try:future.result()
            except Exception as e:
                print('FAILED',futures[future],repr(e),flush=True);failed=True
        if failed:raise SystemExit(1)
