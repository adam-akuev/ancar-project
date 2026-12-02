FROM maven:3.9.6-eclipse-temurin-17 AS build
WORKDIR /app

# Копируем всё, чтобы Maven видел структуру всех модулей
COPY . .

# Собираем только нужный модуль и его зависимости
# Кеш ~/.m2 общий для всех сервисов и переживает пересборки: зависимости качаются один раз.
# sharing=locked — сборки по очереди используют один репозиторий, без гонок и с меньшей нагрузкой на сеть и память.
RUN --mount=type=cache,target=/root/.m2,sharing=locked \
    mvn -B -pl course-service -am clean package -DskipTests -Daether.connector.http.retryHandler.count=5

# Этап запуска
# JDK, а не JRE: course-service компилирует Java-решения учеников (JavaCodeRunner)
FROM eclipse-temurin:17-jdk-alpine
WORKDIR /app

COPY --from=build /app/course-service/target/*.jar app.jar

EXPOSE 8761
ENTRYPOINT ["java", "-jar", "app.jar"]