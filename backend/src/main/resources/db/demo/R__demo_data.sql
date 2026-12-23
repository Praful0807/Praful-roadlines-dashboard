-- DEMO DATA ONLY. Loaded only if SPRING_FLYWAY_LOCATIONS includes classpath:db/demo.
INSERT INTO fleet.vehicle(registration) SELECT 'DEMO-TRUCK-'||i FROM generate_series(1,3) i ON CONFLICT DO NOTHING;
INSERT INTO parties.customer(id,name) VALUES ('00000000-0000-0000-0000-0000000000c1','Demo Customer A') ON CONFLICT DO NOTHING;
INSERT INTO operations.route(id,name) VALUES ('00000000-0000-0000-0000-0000000000a1','Demo route Pune–Nashik') ON CONFLICT DO NOTHING;
INSERT INTO operations.trip(vehicle_id,customer_id,route_id,started_on,completed_on,distance_km,fuel_litres)
 SELECT v.id,'00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1',current_date-i*10,current_date-i*10,200,CASE WHEN i=1 AND v.registration='DEMO-TRUCK-1' THEN 75 ELSE 50 END
 FROM fleet.vehicle v, generate_series(1,8) i WHERE v.registration LIKE 'DEMO-%' AND NOT EXISTS (SELECT 1 FROM operations.trip);
INSERT INTO finance.invoice(customer_id,amount,due_on) SELECT '00000000-0000-0000-0000-0000000000c1',45000,current_date-60 WHERE NOT EXISTS (SELECT 1 FROM finance.invoice);
