#!/bin/sh
# rebuild everything from the current play and trainer pages
cd "$(dirname "$0")" && python3 make.py
