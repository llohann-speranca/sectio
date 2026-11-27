# Host setup (needs a sudo-capable user once)

`leonardo.data` cannot use Docker today (`/var/run/docker.sock` is `root:docker`; members: `systemslab`, `audition`). Secrets path `~/.config/leonardo-wiki` is root-owned, so we use `~/leonardo/config/leonardo-wiki/`.

Run as a sudoer (e.g. `systemslab`):

```bash
sudo usermod -aG docker leonardo.data
sudo mkdir -p /srv/leonardo-wiki/{storage,db,redis,backups}
sudo chown -R leonardo.data:leonardo.data /srv/leonardo-wiki
sudo chown -R leonardo.data:leonardo.data /home/leonardo.data/.config/leonardo-wiki
# optional: prefer /srv for data
# echo 'DATA_DIR=/srv/leonardo-wiki' >> /home/leonardo.data/leonardo/config/leonardo-wiki/leonardo-wiki.env
```

Then as `leonardo.data` (new login so group applies):

```bash
# put Claude key in the secrets file
nano /home/leonardo.data/leonardo/config/leonardo-wiki/leonardo-wiki.env

cd /home/leonardo.data/leonardo/codebase/leonardo-wiki
./deploy/build.sh
./deploy/up.sh
# follow deploy/bootstrap-admin.md
```

Cloudflare Access + Caddy: splice `leonardo-caddy/leonardo/snippets/wiki.leonardocentre.org.caddyfile.snippet`, set DNS, then set `enabled: true` for `wiki` in `leonardo-caddy/leonardo/sites.json`.
