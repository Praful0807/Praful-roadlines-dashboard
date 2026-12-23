-- Current window: 90 days ending p. Prior window: the 90 days before. Reads source tables, writes only analytics.
CREATE FUNCTION analytics.run_intelligence(p date) RETURNS integer LANGUAGE sql AS $$
WITH t AS (SELECT t.*, fuel_litres*100/distance_km AS l100 FROM operations.trip t WHERE completed_on > p-180 AND completed_on <= p),
cur AS (SELECT * FROM t WHERE completed_on > p-90),
e AS (SELECT * FROM expenses.expense WHERE spent_on > p-90 AND spent_on <= p),
tc AS (SELECT c.id, c.route_id, COALESCE(sum(e.amount),0) AS total, COALESCE(sum(e.amount) FILTER (WHERE e.category<>'FUEL'),0) AS other, sum(e.amount) FILTER (WHERE e.category='FUEL') AS fuel
       FROM cur c LEFT JOIN e ON e.trip_id=c.id GROUP BY c.id, c.route_id),
vc AS (SELECT v.id, v.registration, k.km, k.n,
       (COALESCE((SELECT sum(amount) FROM e WHERE vehicle_id=v.id),0)+COALESCE((SELECT sum(amount) FROM maintenance.job WHERE vehicle_id=v.id AND done_on>p-90 AND done_on<=p),0))/k.km AS cpk
       FROM fleet.vehicle v JOIN (SELECT vehicle_id, sum(distance_km) km, count(*) n FROM cur GROUP BY 1) k ON k.vehicle_id=v.id),
med AS (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY cpk)::numeric AS m, count(*) AS fleet FROM vc),
rs AS (SELECT route_id, count(*) n, avg(total) av, percentile_cont(0.5) WITHIN GROUP (ORDER BY other)::numeric med, percentile_cont(0.25) WITHIN GROUP (ORDER BY total)::numeric p25 FROM tc WHERE total>0 GROUP BY 1),
f(rule, subject_id, subject, sample, priority, impact, evidence, action) AS (
 -- 1: trip uses >20% more fuel per km than the vehicle's other trips (min 5)
 SELECT 'FUEL_ANOMALY', c.id, v.registration||' on '||c.completed_on, b.n, CASE WHEN c.l100>b.a*1.4 THEN 'HIGH' ELSE 'MEDIUM' END,
   tc.fuel*(1-b.a/c.l100), jsonb_build_object('litresPer100Km',round(c.l100,1),'baseline',round(b.a,1),'baselineTrips',b.n), 'Check the fuel slips, odometer readings and vehicle condition'
 FROM cur c JOIN fleet.vehicle v ON v.id=c.vehicle_id JOIN tc ON tc.id=c.id
 CROSS JOIN LATERAL (SELECT avg(l100) a, count(l100) n FROM t WHERE vehicle_id=c.vehicle_id AND id<>c.id) b WHERE b.n>=5 AND c.l100>b.a*1.2
 UNION ALL -- 2: cost per km >25% above fleet median (min 3 vehicles)
 SELECT 'HIGH_OPERATING_COST', id, registration, n, 'HIGH', (cpk-m)*km, jsonb_build_object('costPerKm',round(cpk,2),'fleetMedian',round(m,2),'km',km), 'Compare fuel, toll and repair bills with similar vehicles'
 FROM vc, med WHERE fleet>=3 AND cpk>m*1.25
 UNION ALL -- 3: on trips for fewer than 40% of days
 SELECT 'LOW_UTILISATION', v.id, v.registration, d.n, 'MEDIUM', NULL, jsonb_build_object('activeDays',d.n,'windowDays',90), 'Confirm availability, then review allocation'
 FROM fleet.vehicle v CROSS JOIN LATERAL (SELECT count(DISTINCT g::date) n FROM cur c, generate_series(greatest(c.started_on,p-89)::timestamp,c.completed_on::timestamp,interval '1 day') g WHERE c.vehicle_id=v.id) d WHERE d.n<36
 UNION ALL -- 4: non-fuel trip expense over twice the route median (min 5 trips)
 SELECT 'UNUSUAL_TRIP_EXPENSE', tc.id, r.name, rs.n, 'MEDIUM', tc.other-rs.med, jsonb_build_object('nonFuelExpense',tc.other,'routeMedian',rs.med,'routeTrips',rs.n), 'Verify receipts and the reason for the extra spend'
 FROM tc JOIN rs USING(route_id) JOIN operations.route r ON r.id=tc.route_id WHERE rs.n>=5 AND rs.med>0 AND tc.other>rs.med*2
 UNION ALL -- 5: unpaid more than 15 days after due (impact = amount outstanding, not a loss)
 SELECT 'PAYMENT_DELAY', c.id, c.name, count(*), CASE WHEN max(p-i.due_on)>45 THEN 'HIGH' ELSE 'MEDIUM' END, sum(i.amount),
   jsonb_build_object('invoices',count(*),'oldestDaysOverdue',max(p-i.due_on)), 'Follow up on the overdue invoices'
 FROM finance.invoice i JOIN parties.customer c ON c.id=i.customer_id WHERE (i.paid_on IS NULL OR i.paid_on>p) AND i.due_on<p-15 GROUP BY c.id, c.name
 UNION ALL -- 6: maintenance spend up >30% on the prior window
 SELECT 'MAINTENANCE_INCREASE', v.id, v.registration, count(*), 'MEDIUM', sum(amount) FILTER (WHERE done_on>p-90)-sum(amount) FILTER (WHERE done_on<=p-90),
   jsonb_build_object('current',sum(amount) FILTER (WHERE done_on>p-90),'previous',sum(amount) FILTER (WHERE done_on<=p-90)), 'Review repeat repairs and service schedule'
 FROM maintenance.job j JOIN fleet.vehicle v ON v.id=j.vehicle_id WHERE done_on>p-180 AND done_on<=p GROUP BY v.id, v.registration
 HAVING sum(amount) FILTER (WHERE done_on>p-90) > 1.3*sum(amount) FILTER (WHERE done_on<=p-90)
 UNION ALL -- 7: route average cost >15% above its cheapest quartile
 SELECT 'ROUTE_COST_OPPORTUNITY', r.id, r.name, rs.n, 'LOW', (rs.av-rs.p25)*rs.n, jsonb_build_object('averageTripCost',round(rs.av,2),'lowerQuartile',round(rs.p25,2),'trips',rs.n), 'Compare the cheaper trips: stops, tolls, fuel station'
 FROM rs JOIN operations.route r ON r.id=rs.route_id WHERE rs.n>=5 AND rs.av>rs.p25*1.15
 UNION ALL -- 8: completed bookings down >40% (prior at least 4)
 SELECT 'BOOKING_DECLINE', c.id, c.name, count(*), 'HIGH', NULL, jsonb_build_object('current',count(*) FILTER (WHERE completed_on>p-90),'previous',count(*) FILTER (WHERE completed_on<=p-90)), 'Contact the customer to learn why bookings fell'
 FROM t JOIN parties.customer c ON c.id=t.customer_id GROUP BY c.id, c.name
 HAVING count(*) FILTER (WHERE completed_on<=p-90)>=4 AND count(*) FILTER (WHERE completed_on>p-90) < 0.6*count(*) FILTER (WHERE completed_on<=p-90)
),
u AS (INSERT INTO analytics.recommendation(rule,subject_id,subject,period_end,priority,confidence,impact,evidence,action)
 SELECT rule,subject_id,subject,p,priority, CASE WHEN sample>=10 THEN 'HIGH' WHEN sample>=5 THEN 'MEDIUM' ELSE 'LOW' END, round(impact,2), evidence, action FROM f
 ON CONFLICT (rule,subject_id,period_end) DO UPDATE SET priority=EXCLUDED.priority, confidence=EXCLUDED.confidence, impact=EXCLUDED.impact, evidence=EXCLUDED.evidence
 WHERE analytics.recommendation.status='NEW' RETURNING 1)
SELECT count(*)::int FROM u
$$;
