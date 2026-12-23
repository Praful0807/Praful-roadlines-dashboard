-- UUID keys, NUMERIC money, TIMESTAMPTZ audit fields.
DO $$ DECLARE t text; BEGIN FOR t IN SELECT unnest(ARRAY[
 'fleet.vehicle|registration text NOT NULL UNIQUE',
 'parties.customer|name text NOT NULL',
 'operations.route|name text NOT NULL',
 'operations.trip|vehicle_id uuid NOT NULL REFERENCES fleet.vehicle, customer_id uuid NOT NULL REFERENCES parties.customer, route_id uuid NOT NULL REFERENCES operations.route, started_on date NOT NULL, completed_on date, distance_km numeric(10,2) NOT NULL CHECK (distance_km>0), fuel_litres numeric(10,2)',
 'expenses.expense|vehicle_id uuid NOT NULL REFERENCES fleet.vehicle, trip_id uuid REFERENCES operations.trip, category text NOT NULL, amount numeric(14,2) NOT NULL CHECK (amount>=0), spent_on date NOT NULL',
 'maintenance.job|vehicle_id uuid NOT NULL REFERENCES fleet.vehicle, amount numeric(14,2) NOT NULL CHECK (amount>=0), done_on date NOT NULL',
 'finance.invoice|customer_id uuid NOT NULL REFERENCES parties.customer, amount numeric(14,2) NOT NULL, due_on date NOT NULL, paid_on date',
 'analytics.recommendation|rule text NOT NULL, subject_id uuid NOT NULL, subject text NOT NULL, period_end date NOT NULL, priority text NOT NULL, confidence text NOT NULL, impact numeric(14,2), evidence jsonb NOT NULL, action text NOT NULL, status text NOT NULL DEFAULT ''NEW'' CHECK (status IN (''NEW'',''ACCEPTED'',''DISMISSED'',''DONE'')), UNIQUE (rule,subject_id,period_end)',
 'analytics.recommendation_review|recommendation_id uuid NOT NULL REFERENCES analytics.recommendation, from_status text NOT NULL, to_status text NOT NULL'
]) LOOP EXECUTE format('CREATE TABLE %s (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), %s, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())', split_part(t,'|',1), split_part(t,'|',2)); END LOOP; END $$;

CREATE FUNCTION analytics.log_review() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 NEW.updated_at := now();
 IF NEW.status <> OLD.status THEN INSERT INTO analytics.recommendation_review(recommendation_id,from_status,to_status) VALUES (OLD.id,OLD.status,NEW.status); END IF;
 RETURN NEW; END $$;
CREATE TRIGGER review_log BEFORE UPDATE ON analytics.recommendation FOR EACH ROW EXECUTE FUNCTION analytics.log_review();
