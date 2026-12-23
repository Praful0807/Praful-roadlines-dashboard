package in.prafulroadlines.common;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class ApiExceptionHandlerTest {
    @Test
    void hidesInternalDetails() {
        var problem = new ApiExceptionHandler().unexpected(new RuntimeException("secret"));
        assertEquals(500, problem.getStatus());
        assertFalse(problem.getDetail().contains("secret"));
    }
}
