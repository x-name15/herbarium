BINARY ?= bin/herbarium
GARDEN ?= examples/garden
ADDR ?= 127.0.0.1:4321
GO ?= go

.PHONY: build test lint dev-api clean

build:
	$(GO) build -o $(BINARY) ./cmd/herbarium

test:
	$(GO) test -race -count=1 ./...

lint:
	$(GO) vet ./...

dev-api:
	$(GO) run ./cmd/herbarium serve --garden $(GARDEN) --addr $(ADDR)

clean:
	rm -rf bin dist
