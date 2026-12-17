# TI-56 für macOS. Aufruf von der Projektwurzel: make -C @App/ti56-mac <ziel>
P := $(CURDIR)

.PHONY: build run test clean

build:
	bash scripts/make-app.sh "$(P)"

run: build
	open "build/TI-56.app"

test:
	node test/engine.test.js

clean:
	rm -rf build .build
