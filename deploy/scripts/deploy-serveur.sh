#!/usr/bin/env bash
# Mise en ligne sur le serveur actuel (code dans /var/www/biolinko, sans dossiers « releases »).
# Tout est préparé à part ; le site ne change qu'à la fin, en quelques secondes.
# Usage, connecté au serveur :   bash /var/www/biolinko/deploy/scripts/deploy-serveur.sh
# Revenir en arrière :           bash /var/www/biolinko/deploy/scripts/deploy-serveur.sh <ancien commit>
set -euo pipefail
umask 002

APP=/var/www/biolinko
PHP=/usr/bin/php8.4
BACKUPS="$HOME/sauvegardes-biolinko"
cd "$APP"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "✗ Des fichiers sont modifiés sur le serveur : envoyez-les d'abord sur git."; git status --short; exit 1
fi

git fetch origin main
BEFORE=$(git rev-parse HEAD)
TARGET=$(git rev-parse --verify "${1:-origin/main}^{commit}")
if [ -z "${1:-}" ] && ! git merge-base --is-ancestor HEAD "$TARGET"; then
    echo "✗ Le serveur a des commits absents de GitHub : envoyez-les d'abord."; exit 1
fi
echo "→ $(git rev-parse --short "$BEFORE") vers $(git rev-parse --short "$TARGET")"

echo "→ Sauvegarde de la base et du .env"
mkdir -p "$BACKUPS" && chmod 700 "$BACKUPS"
STAMP=$(date +%Y%m%d-%H%M%S)
env_value() { grep -m1 "^$1=" .env | cut -d= -f2- | sed -E "s/^[\"'](.*)[\"']\$/\1/"; }
PGPASSWORD="$(env_value DB_PASSWORD)" pg_dump -h "$(env_value DB_HOST)" -p "$(env_value DB_PORT)" -U "$(env_value DB_USERNAME)" -Fc "$(env_value DB_DATABASE)" > "$BACKUPS/base-$STAMP.dump"
[ -s "$BACKUPS/base-$STAMP.dump" ] || { echo "✗ Sauvegarde vide, arrêt."; exit 1; }
cp -p .env "$BACKUPS/env-$STAMP"
chmod 600 "$BACKUPS"/*-"$STAMP"*

echo "→ Préparation à part (le site tourne toujours)"
WORK=$(mktemp -d /var/tmp/biolinko-XXXXXX)
trap 'git worktree remove --force "$WORK/code" 2>/dev/null || true; rm -rf "$WORK"' EXIT
git worktree add --detach "$WORK/code" "$TARGET" >/dev/null
cd "$WORK/code"
ln -s "$APP/.env" .env
mkdir -p bootstrap/cache storage/framework/{cache/data,sessions,views} storage/logs
$PHP "$(command -v composer)" install --no-dev --optimize-autoloader --no-interaction --no-progress
npm ci --no-audit --no-fund
npm run build
[ -s public/build/manifest.json ] && [ -s bootstrap/ssr/ssr.js ] || { echo "✗ Build incomplet, arrêt : rien n'a changé en ligne."; exit 1; }

# Les migrations ne font qu'ajouter : l'ancien code continue de fonctionner pendant la bascule
[ -n "${1:-}" ] || { echo "→ Base de données"; $PHP artisan migrate --force; }

echo "→ Bascule"
cd "$APP"
rsync -a "$WORK/code/public/build/assets/" public/build/assets/    # anciens fichiers gardés pour les pages déjà ouvertes
rsync -a --delete "$WORK/code/vendor/" vendor/
git reset --hard "$TARGET" >/dev/null
rsync -a "$WORK/code/public/build/manifest.json" public/build/manifest.json
rsync -a --delete "$WORK/code/bootstrap/ssr/" bootstrap/ssr/
rsync -a --delete "$WORK/code/node_modules/" node_modules/
if $PHP artisan list --raw | grep -q '^push:keys'; then $PHP artisan push:keys; fi    # une seule fois, jamais remplacées
$PHP artisan optimize
sudo supervisorctl restart biolinko-ssr biolinko-worker
sudo systemctl reload php8.4-fpm
node deploy/scripts/prune-build.mjs 2>/dev/null || true

echo "→ Vérification"
sleep 4
for path in / /login /manifest.json /sw.js; do
    code=$(curl -s -o /dev/null -m 15 -w '%{http_code}' "https://biolinko.app$path")
    echo "  $code  $path"
    [ "$code" = 200 ] || BAD=1
done
if [ -n "${BAD:-}" ]; then
    echo "✗ Une page ne répond pas. Retour : bash $APP/deploy/scripts/deploy-serveur.sh $BEFORE"; exit 1
fi
echo "✓ En ligne. Version précédente : $BEFORE · sauvegarde : $BACKUPS/base-$STAMP.dump"
