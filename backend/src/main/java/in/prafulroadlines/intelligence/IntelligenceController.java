package in.prafulroadlines.intelligence;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/intelligence")
public class IntelligenceController {
    private final JdbcClient db;
    public IntelligenceController(JdbcClient db) { this.db = db; }

    @GetMapping
    List<Map<String, Object>> list(@RequestParam(defaultValue = "") String status, @RequestParam(defaultValue = "") String priority) {
        return db.sql("""
                SELECT id, rule, subject, period_end::text AS "periodEnd", priority, confidence, impact, evidence::text AS evidence, action, status
                FROM analytics.recommendation
                WHERE (:s = '' OR status = :s) AND (:p = '' OR priority = :p)
                ORDER BY period_end DESC, array_position(ARRAY['HIGH','MEDIUM','LOW'], priority) LIMIT 200""")
                .param("s", status).param("p", priority).query().listOfRows();
    }

    @PostMapping("/run")
    Map<String, Integer> run() {
        return Map.of("changed", db.sql("SELECT analytics.run_intelligence(:d)").param("d", LocalDate.now()).query(Integer.class).single());
    }

    @PatchMapping("/{id}")
    void review(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        String status = body.get("status");
        if (status == null || !Set.of("NEW", "ACCEPTED", "DISMISSED", "DONE").contains(status))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown status");
        if (db.sql("UPDATE analytics.recommendation SET status = :s WHERE id = :id").param("s", status).param("id", id).update() == 0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    @GetMapping("/{id}/history")
    List<Map<String, Object>> history(@PathVariable UUID id) {
        return db.sql("SELECT from_status AS \"from\", to_status AS \"to\", created_at::text AS at FROM analytics.recommendation_review WHERE recommendation_id = :id ORDER BY created_at")
                .param("id", id).query().listOfRows();
    }
}
