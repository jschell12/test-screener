.PHONY: install up down

install:
	npm install

up:
	npm start

down:
	pkill -f "electron ." || true
