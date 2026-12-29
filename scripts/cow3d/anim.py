import json,math
FPS,DUR=30,12.0; N=int(FPS*DUR); ease=lambda x:x*x*x*(x*(6*x-15)+10)
K=[(1.6,.7,.40,.10,-.05,1,-.5),(5.0,.85,-.30,-.06,.09,-1,.5),(8.6,.75,0,0,0,0,0)]
def at(t):
    cur=(0,)*5; t%=DUR
    for b,d,*v in K:
        if t>=b: k=ease(min(1,(t-b)/d)); cur=tuple(c+(x-c)*k for c,x in zip(cur,v))
    return cur
def blink(t):
    b=0
    for c in (1.7,3.6,5.1,7.2,7.5,10.6):
        d=t-c
        if -.07<d<=0: b=max(b,ease(1+d/.07))
        elif 0<d<.13: b=max(b,1-ease(d/.13))
    return b
sub=8; dt=1/FPS/sub; x=y=e=vx=vy=ve=0; py=at(0); pv=(0,0,0); F=[]
for i in range(N):
    for j in range(sub):
        p=at((i+j/sub)/FPS); v=tuple((p[k]-py[k])/dt for k in range(3)); a=tuple((v[k]-pv[k])/dt for k in range(3)); py,pv=p,v
        vx+=(-.4*a[0]-.6*a[2]-90*x-9*vx)*dt; x+=vx*dt; vy+=(a[1]-100*y-10*vy)*dt; y+=vy*dt; ve+=(a[2]*1.2+a[1]-120*e-11*ve)*dt; e+=ve*dt
    F.append([i/FPS,at(i/FPS),x,y,e])
mx,my,me=(max(abs(f[k]) for f in F) for k in (2,3,4)); q=lambda v,s:round(v/s)*s
R=[dict(POSE=[q(p[1],.002),q(p[0],.002),q(p[2],.002)],LOOK=[q(p[3],.02),q(p[4],.02)],BLINK=round(blink(t),2),BREATH=0,EAR=q(e/me*.17,.006),TIP=[q(x/mx*.11,.004),q(y/my*.07,.004)],ZOOM=4.3,CY=.1) for t,p,x,y,e in F]
uniq,idx={},[]
for f in R: idx.append(uniq.setdefault(json.dumps(f),len(uniq)))
U=[json.loads(k) for k in uniq]; json.dump(U,open('win.json','w')); json.dump([{**u,'HAT':0} for u in U],open('plain.json','w')); json.dump(idx,open('idx.json','w')); print(len(U),'khung khác nhau /',N)
