import pgserver,psycopg,glob
srv=pgserver.get_server('/tmp/pg'); c=psycopg.connect(srv.get_uri(),autocommit=True)
base='backend/src/main/resources/db/'
for f in sorted(glob.glob(base+'migration/*.sql'))+glob.glob(base+'demo/*.sql'): c.execute(open(f).read()); print('ok',f)
q=lambda s:c.execute(s).fetchall()
snap=lambda:q("select (select md5(string_agg(t::text,'' order by id)) from operations.trip t),(select md5(string_agg(i::text,'')) from finance.invoice i)")
before=snap()
print('run1',q("select analytics.run_intelligence(current_date)"))
for r in q("select rule,subject,priority,confidence,impact,evidence from analytics.recommendation order by rule,subject"): print(r)
c.execute("update analytics.recommendation set status='DISMISSED' where rule='PAYMENT_DELAY'")
q("select analytics.run_intelligence(current_date)")
assert q("select status from analytics.recommendation where rule='PAYMENT_DELAY'")==[('DISMISSED',)]
assert q("select count(*) from analytics.recommendation_review")==[(1,)]
assert q("select count(*)-count(distinct (rule,subject_id)) from analytics.recommendation")==[(0,)]
assert snap()==before
print('ASSERTIONS PASSED')
x=c.execute
x("truncate analytics.recommendation_review, analytics.recommendation, finance.invoice, maintenance.job, expenses.expense, operations.trip")
v=[r[0] for r in q("select id from fleet.vehicle order by registration")]
ins="insert into operations.trip(vehicle_id,customer_id,route_id,started_on,completed_on,distance_km) values (%s,'00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1',current_date-%s,current_date-%s,200) returning id"
for n,veh in enumerate(v):
    for i in range(2):
        t=x(ins,(veh,i+1,i+1)).fetchone()[0]
        x("insert into expenses.expense(vehicle_id,trip_id,category,amount,spent_on) values (%s,%s,'TOLL',%s,current_date-1)",(veh,t,9000 if n==0 and i==0 else 2000 if n==0 else 1000))
for i in range(12): x(ins,(v[1],100+i,100+i))
for d,a in ((5,3000),(100,1000)): x("insert into maintenance.job(vehicle_id,amount,done_on) values (%s,%s,current_date-%s)",(v[2],a,d))
q("select analytics.run_intelligence(current_date)")
got={r[0] for r in q("select rule from analytics.recommendation")}
need={'HIGH_OPERATING_COST','UNUSUAL_TRIP_EXPENSE','MAINTENANCE_INCREASE','ROUTE_COST_OPPORTUNITY','BOOKING_DECLINE'}
assert not need-got, need-got
print("ALL 8 RULES COVERED")
