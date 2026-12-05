#!/bin/sh
# Prepare config only when absent. Existing production config always wins.
set -eu
source_root=$1
target_root=$2
mkdir -p "$target_root/data"
if [ ! -e "$target_root/data/config.json" ]; then
    if [ -f "$source_root/data/config.json" ]; then
        cp -p "$source_root/data/config.json" "$target_root/data/config.json"
    else
        cp -p "$source_root/data/config.example.json" "$target_root/data/config.json"
        echo 'Initialized fictional config. Review before using real data.'
    fi
fi
python3 - "$target_root/data/config.json" "$source_root/server" <<'PY'
import json, sys
sys.path.insert(0, sys.argv[2])
from configuration import validate_config
with open(sys.argv[1], encoding='utf-8') as source:
    validate_config(json.load(source))
PY
