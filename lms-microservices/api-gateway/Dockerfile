FROM maven:3.9.6-eclipse-temurin-17 AS build
WORKDIR /app

COPY . .

# Кеш ~/.m2 общий для всех сервисов и переживает пересборки: зависимости качаются один раз.
# sharing=locked — сборки по очереди используют один репозиторий, без гонок и с меньшей нагрузкой на сеть и память.
RUN --mount=type=cache,target=/root/.m2,sharing=locked \
    mvn -B -pl api-gateway -am clean package -DskipTests -Daether.connector.http.retryHandler.count=5

FROM eclipse-temurin:17-jre-alpine
WORKDIR /app

COPY --from=build /app/api-gateway/target/*.jar app.jar

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "app.jar"]