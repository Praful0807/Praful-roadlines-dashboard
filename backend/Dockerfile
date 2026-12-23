FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY src src
RUN mvn -B -q package
FROM eclipse-temurin:21-jre
COPY --from=build /app/target/backend-0.1.0.jar /app.jar
USER 1000
ENTRYPOINT ["java","-jar","/app.jar"]
