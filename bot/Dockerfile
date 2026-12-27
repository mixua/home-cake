# Збирати з кореня репозиторію: docker build -f bot/Dockerfile .
FROM golang:1.27.5-trixie@sha256:9e90ede802d84ae4c908cea5ebd9751386bd5c925d94e51c45b38844341e4e50 AS build
WORKDIR /src
COPY bot/go.mod bot/*.go ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /bot .

FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
COPY --from=build /bot /bot
COPY catalog.js /catalog.js
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/bot"]
