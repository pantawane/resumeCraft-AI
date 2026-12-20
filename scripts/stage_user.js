const stage = db.getSiblingDB('resumecraft_stage');
stage.createUser({
  user: 'stage',
  pwd: require('fs').readFileSync('/run/secrets/mongo_password', 'utf8').trim(),
  roles: [{ role: 'readWrite', db: 'resumecraft_stage' }],
});
