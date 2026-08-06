FROM eclipse-temurin:21-jdk AS build

ARG CFR_VERSION=0.152

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN curl -fsSL -o cfr.jar "https://github.com/leibnitz27/cfr/releases/download/${CFR_VERSION}/cfr-${CFR_VERSION}.jar" \
    || curl -fsSL -o cfr.jar "https://www.benf.org/other/cfr/cfr-${CFR_VERSION}.jar"

COPY DecompilerServer.java .
RUN javac DecompilerServer.java

FROM eclipse-temurin:21-jre

WORKDIR /app

COPY --from=build /app/cfr.jar /app/cfr.jar
COPY --from=build /app/*.class /app/

EXPOSE 8090

ENTRYPOINT ["java", "-cp", "/app", "DecompilerServer"]
