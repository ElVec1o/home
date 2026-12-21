#!/bin/bash
curl -s -m 600 -X POST localhost:9345 -d "$1"; echo
