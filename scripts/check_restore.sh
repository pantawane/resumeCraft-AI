#!/bin/bash
set -euo pipefail
db=resumecraft_stage
umask 077
work=$(mktemp -d)
trap 'rm -f "$work/auth" "$work/snapshot"; rmdir "$work"' EXIT
printf 'password: "%s"\n' "$(cat /run/secrets/mongo_password)" > "$work/auth"
options=(--config="$work/auth" --username=stage --authenticationDatabase="$db")
mongodump "${options[@]}" --db="$db" --collection=resumes --archive="$work/snapshot"
mongorestore "${options[@]}" --archive="$work/snapshot" --nsFrom="$db.resumes" --nsTo="$db.restored" --noIndexRestore
mongosh --quiet "$db" --eval '
db.auth("stage", require("fs").readFileSync("/run/secrets/mongo_password","utf8").trim())
const originals = db.resumes.find().sort({_id:1}).toArray()
const copies = db.restored.find().sort({_id:1}).toArray()
if (!originals.length || EJSON.stringify(originals) !== EJSON.stringify(copies)) quit(1)
print("PASS restored " + originals.length + " synthetic resumes")
'
