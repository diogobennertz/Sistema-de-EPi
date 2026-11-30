# Build
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY Projetos/epi-sistema/epi-sistema/pom.xml .
RUN mvn -q -B dependency:go-offline
COPY Projetos/epi-sistema/epi-sistema/src ./src
RUN mvn -q -B package -DskipTests

# Run
FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
ENV JAVA_OPTS="-Xmx384m"
EXPOSE 8080
CMD ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
