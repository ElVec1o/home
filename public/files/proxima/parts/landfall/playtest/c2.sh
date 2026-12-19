#!/bin/bash
# usage: c.sh '{"cmd":"click","x":1,"y":2}'
curl -s -m 600 -X POST localhost:9334 -d "$1"; echo
